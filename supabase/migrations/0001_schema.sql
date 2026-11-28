-- NumPy · 0001 · tables, constraints, triggers, calendar view
-- Run the migrations in order: 0001 → 0002 → 0003.
-- Principle: every rule the client checks is checked again here, because
-- the client is untrusted. Data is kept minimal on purpose.

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 40),
  dob             date not null check (dob between date '1900-01-01' and date '2100-01-01'),
  height_cm       numeric(5,1) not null check (height_cm between 100 and 230),
  timezone        text not null default 'Asia/Kolkata' check (char_length(timezone) <= 64),
  tone            text not null default 'roast' check (tone in ('roast', 'gentle')),
  tracks_periods  boolean not null default false,
  quiet_start     time not null default '22:00',
  quiet_end       time not null default '07:00',
  onboarding_done boolean not null default false,
  created_at      timestamptz not null default now()
);

-- NumPy is for adults (18+). Also keeps us clear of children's-data rules.
create function public.enforce_adult() returns trigger
language plpgsql as $$
begin
  if new.dob > (current_date - interval '18 years')::date then
    raise exception 'must_be_adult' using errcode = '22023';
  end if;
  return new;
end $$;

create trigger profiles_adult
  before insert or update of dob on public.profiles
  for each row execute function public.enforce_adult();

-- ───────────────────────── goals ─────────────────────────
-- weight: target_value = target weight (kg), start_value = weight when the goal was set.
-- water: ml per day. steps: steps per day.
create table public.goals (
  user_id      uuid not null references auth.users (id) on delete cascade,
  metric       text not null check (metric in ('weight', 'water', 'steps')),
  target_value numeric(8,2) not null,
  start_value  numeric(8,2),
  updated_at   timestamptz not null default now(),
  primary key (user_id, metric),
  constraint goals_range check (
    case
      when metric = 'weight' then target_value between 30 and 300
                                  and start_value is not null
                                  and start_value between 30 and 300
      when metric = 'water'  then target_value between 500 and 6000
      when metric = 'steps'  then target_value between 1000 and 40000
      else false
    end
  )
);

-- ───────────────────────── daily logs ─────────────────────────
create table public.weight_logs (
  user_id    uuid not null references auth.users (id) on delete cascade,
  log_date   date not null,
  weight_kg  numeric(5,2) not null check (weight_kg between 30 and 300),
  created_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

create table public.water_logs (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  log_date  date not null,
  amount_ml integer not null check (amount_ml between 1 and 3000),
  logged_at timestamptz not null default now()
);
create index water_logs_user_date on public.water_logs (user_id, log_date);

create table public.step_logs (
  user_id  uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  steps    integer not null check (steps between 0 and 100000),
  primary key (user_id, log_date)
);

create table public.mood_logs (
  user_id  uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  mood     smallint not null check (mood between 1 and 5),
  tags     text[] not null default '{}' check (cardinality(tags) <= 8),
  note     text check (char_length(note) <= 280),
  primary key (user_id, log_date)
);

create table public.food_logs (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references auth.users (id) on delete cascade,
  log_date  date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  ate       boolean not null default true,   -- false = "skipped"
  note      text check (char_length(note) <= 140),
  logged_at timestamptz not null default now()
);
create index food_logs_user_date on public.food_logs (user_id, log_date);
-- one entry per main meal per day; snacks can repeat
create unique index food_logs_one_main_meal
  on public.food_logs (user_id, log_date, meal_type) where meal_type <> 'snack';

create table public.period_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  start_date date not null,
  end_date   date,
  flow       text check (flow in ('light', 'medium', 'heavy')),
  symptoms   text[] not null default '{}' check (cardinality(symptoms) <= 12),
  created_at timestamptz not null default now(),
  check (end_date is null or (end_date >= start_date and end_date - start_date <= 14))
);
create index period_logs_user_start on public.period_logs (user_id, start_date);

-- Generic numeric wellness metrics (one value per metric per day).
create table public.wellness_logs (
  user_id  uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  metric   text not null,
  value    numeric(8,2) not null,
  primary key (user_id, log_date, metric),
  constraint wellness_range check (
    case
      when metric = 'sleep_hours'     then value between 0 and 24
      when metric = 'workout_minutes' then value between 0 and 1440
      when metric in ('energy', 'stress', 'pain') then value between 1 and 5
      when metric = 'heart_rate'      then value between 20 and 250
      when metric = 'bp_systolic'     then value between 50 and 260
      when metric = 'bp_diastolic'    then value between 30 and 160
      when metric = 'caffeine_cups'   then value between 0 and 30
      when metric = 'alcohol_units'   then value between 0 and 50
      when metric = 'screen_hours'    then value between 0 and 24
      when metric in ('waist_cm', 'hip_cm', 'chest_cm') then value between 20 and 250
      else false
    end
  )
);

-- Logs can be backdated but not set in the future (1 day of slack for time zones).
create function public.reject_future_date() returns trigger
language plpgsql as $$
declare
  d date := (to_jsonb(new) ->> tg_argv[0])::date;
begin
  if d > (now() at time zone 'Asia/Kolkata')::date + 1 then
    raise exception 'date_in_future' using errcode = '22008';
  end if;
  return new;
end $$;

create trigger weight_logs_no_future   before insert or update on public.weight_logs   for each row execute function public.reject_future_date('log_date');
create trigger water_logs_no_future    before insert or update on public.water_logs    for each row execute function public.reject_future_date('log_date');
create trigger step_logs_no_future     before insert or update on public.step_logs     for each row execute function public.reject_future_date('log_date');
create trigger mood_logs_no_future     before insert or update on public.mood_logs     for each row execute function public.reject_future_date('log_date');
create trigger food_logs_no_future     before insert or update on public.food_logs     for each row execute function public.reject_future_date('log_date');
create trigger wellness_logs_no_future before insert or update on public.wellness_logs for each row execute function public.reject_future_date('log_date');
create trigger period_logs_no_future   before insert or update on public.period_logs   for each row execute function public.reject_future_date('start_date');

-- ───────────────────────── partner linking ─────────────────────────
-- One-to-one by construction: partnership_members.user_id is the primary key,
-- so a user can belong to at most one partnership, and only the RPCs in 0003
-- can create or remove rows here.
create table public.partnerships (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table public.partnership_members (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  partnership_id uuid not null references public.partnerships (id) on delete cascade
);
create index partnership_members_pid on public.partnership_members (partnership_id);

-- If either member leaves (unlink or account deletion), the whole partnership dissolves.
create function public.dissolve_partnership() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.partnerships where id = old.partnership_id;
  return old;
end $$;

create trigger partnership_members_dissolve
  after delete on public.partnership_members
  for each row execute function public.dissolve_partnership();

-- One live invite code per user. Plain text on purpose: a 30-bit code gives no
-- protection once hashed (it can be brute-forced offline in seconds). The real
-- defences are the 2-hour expiry, single use, RLS, and rate limits in 0003.
create table public.invite_codes (
  creator_id uuid primary key references auth.users (id) on delete cascade,
  code       text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{3}-[A-HJ-NP-Z2-9]{3}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.invite_attempts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index invite_attempts_user_time on public.invite_attempts (user_id, attempted_at);
create index invite_attempts_time on public.invite_attempts (attempted_at);

-- What the partner may see. No row = default (everything except periods).
create table public.share_settings (
  owner_id           uuid not null references auth.users (id) on delete cascade,
  metric             text not null check (metric in ('weight', 'water', 'steps', 'mood', 'food', 'periods', 'wellness')),
  visible_to_partner boolean not null,
  consented_at       timestamptz,
  primary key (owner_id, metric),
  -- sharing periods requires a recorded consent
  check (metric <> 'periods' or visible_to_partner = false or consented_at is not null)
);

-- ───────────────────────── notifications ─────────────────────────
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  endpoint   text not null unique check (char_length(endpoint) <= 1000),
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

create table public.notification_prefs (
  user_id        uuid not null references auth.users (id) on delete cascade,
  category       text not null check (category in ('water', 'steps', 'weight', 'food', 'mood', 'period', 'goals', 'partner')),
  enabled        boolean not null default true,
  preferred_time time,
  primary key (user_id, category)
);

create table public.notification_templates (
  id       uuid primary key default gen_random_uuid(),
  category text not null check (category in ('water', 'steps', 'weight', 'food', 'mood', 'period', 'goals', 'partner')),
  tone     text not null check (tone in ('roast', 'gentle')),
  body     text not null check (char_length(body) <= 200),  -- {name} is replaced when sent
  active   boolean not null default true
);

create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  category   text not null,
  body       text not null check (char_length(body) <= 300),
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index notifications_user_time on public.notifications (user_id, created_at desc);

-- ───────────────────────── calendar view ─────────────────────────
-- One row per day with progress (0..1) for each ring. security_invoker makes
-- the view obey the caller's RLS, so a partner only sees what was shared.
-- Note: rings use the *current* goals, so changing a goal re-scores past days.
create view public.daily_summaries with (security_invoker = true) as
with days as (
  select user_id, log_date from public.water_logs
  union
  select user_id, log_date from public.step_logs
  union
  select user_id, log_date from public.weight_logs
),
water as (
  select user_id, log_date, sum(amount_ml)::integer as water_ml
  from public.water_logs
  group by user_id, log_date
)
select
  d.user_id,
  d.log_date,
  coalesce(w.water_ml, 0) as water_ml,
  s.steps,
  wt.weight_kg,
  case when gw.target_value > 0
       then least(1, coalesce(w.water_ml, 0)::numeric / gw.target_value) end as water_pct,
  case when s.steps is not null and gs.target_value > 0
       then least(1, s.steps::numeric / gs.target_value) end as steps_pct,
  case
    when wt.weight_kg is null or gt.target_value is null then null
    when gt.start_value = gt.target_value then 1
    else greatest(0, least(1, (gt.start_value - wt.weight_kg) / (gt.start_value - gt.target_value)))
  end as weight_pct
from days d
left join water w            on w.user_id = d.user_id  and w.log_date = d.log_date
left join public.step_logs s on s.user_id = d.user_id  and s.log_date = d.log_date
left join public.weight_logs wt on wt.user_id = d.user_id and wt.log_date = d.log_date
left join public.goals gw on gw.user_id = d.user_id and gw.metric = 'water'
left join public.goals gs on gs.user_id = d.user_id and gs.metric = 'steps'
left join public.goals gt on gt.user_id = d.user_id and gt.metric = 'weight';

-- ───────────────────────── realtime ─────────────────────────
-- Lets a partner's screen update live. Realtime still honours RLS.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.weight_logs, public.water_logs, public.step_logs, public.mood_logs,
      public.food_logs, public.period_logs, public.wellness_logs,
      public.partnership_members, public.notifications;
  end if;
end $$;
