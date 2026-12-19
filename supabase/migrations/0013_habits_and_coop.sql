-- NumPy · 0013 · Micro-habits, Duo Co-op Challenges & Partner Nudges

-- Helper RPC to fetch the current user's partnership_id cleanly
create or replace function public.get_my_partnership_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select partnership_id
  from public.partnership_members
  where user_id = auth.uid()
  limit 1;
$$;

grant execute on function public.get_my_partnership_id() to authenticated;

-- ── 1. Micro-habits ──
create table if not exists public.habits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  title      text not null check (char_length(trim(title)) between 1 and 40),
  emoji      text not null default '✨' check (char_length(emoji) between 1 and 8),
  sort_order integer not null default 0,
  archived   boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists habits_user_idx on public.habits (user_id, archived, sort_order);

alter table public.habits enable row level security;

create policy habits_select_own on public.habits
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy habits_insert_own on public.habits
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy habits_update_own on public.habits
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy habits_delete_own on public.habits
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy habits_select_partner on public.habits
  for select to authenticated
  using (
    exists (
      select 1
      from public.partnership_members m1
      join public.partnership_members m2
        on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
      where m1.user_id = (select auth.uid()) and m2.user_id = habits.user_id
    )
  );

-- ── 2. Micro-habit daily completions ──
create table if not exists public.habit_logs (
  habit_id   uuid not null references public.habits (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  log_date   date not null,
  created_at timestamptz not null default now(),
  primary key (habit_id, log_date)
);

create index if not exists habit_logs_user_date_idx on public.habit_logs (user_id, log_date);

alter table public.habit_logs enable row level security;

create policy habit_logs_select_own on public.habit_logs
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy habit_logs_insert_own on public.habit_logs
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy habit_logs_delete_own on public.habit_logs
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy habit_logs_select_partner on public.habit_logs
  for select to authenticated
  using (
    exists (
      select 1
      from public.partnership_members m1
      join public.partnership_members m2
        on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
      where m1.user_id = (select auth.uid()) and m2.user_id = habit_logs.user_id
    )
  );

create trigger habit_logs_no_future
  before insert or update on public.habit_logs
  for each row execute function public.reject_future_date('log_date');

-- ── 3. Duo 5/7-day Co-op Challenges ──
create table if not exists public.coop_challenges (
  id             uuid primary key default gen_random_uuid(),
  partnership_id uuid not null,
  created_by     uuid not null references auth.users (id) on delete cascade,
  metric         text not null check (metric in ('water', 'steps', 'habits')),
  title          text not null check (char_length(trim(title)) between 2 and 60),
  duration_days  integer not null check (duration_days in (5, 7)),
  target_hits    integer not null check (target_hits between 2 and 20),
  start_date     date not null,
  end_date       date not null,
  status         text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  created_at     timestamptz not null default now()
);

create index if not exists coop_challenges_partner_idx on public.coop_challenges (partnership_id, status, created_at desc);

alter table public.coop_challenges enable row level security;

create policy coop_challenges_member_all on public.coop_challenges
  for all to authenticated
  using (
    exists (
      select 1 from public.partnership_members m
      where m.partnership_id = coop_challenges.partnership_id
        and m.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.partnership_members m
      where m.partnership_id = coop_challenges.partnership_id
        and m.user_id = (select auth.uid())
    )
  );

-- ── 4. Partner Pokes & Emoji Reactions ──
create table if not exists public.partner_nudges (
  id          uuid primary key default gen_random_uuid(),
  sender_id   uuid not null references auth.users (id) on delete cascade,
  receiver_id uuid not null references auth.users (id) on delete cascade,
  kind        text not null check (kind in ('poke', 'reaction')),
  emoji       text not null default '❤️' check (char_length(emoji) between 1 and 8),
  message     text not null check (char_length(trim(message)) between 1 and 120),
  log_date    date not null default current_date,
  created_at  timestamptz not null default now()
);

create index if not exists partner_nudges_pair_idx on public.partner_nudges (receiver_id, created_at desc);
create index if not exists partner_nudges_sender_idx on public.partner_nudges (sender_id, kind, created_at desc);

alter table public.partner_nudges enable row level security;

create policy partner_nudges_select_participants on public.partner_nudges
  for select to authenticated
  using ((select auth.uid()) in (sender_id, receiver_id));

create policy partner_nudges_insert_partner on public.partner_nudges
  for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and exists (
      select 1
      from public.partnership_members m1
      join public.partnership_members m2
        on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
      where m1.user_id = (select auth.uid()) and m2.user_id = partner_nudges.receiver_id
    )
  );

create policy partner_nudges_delete_own on public.partner_nudges
  for delete to authenticated
  using ((select auth.uid()) = sender_id);