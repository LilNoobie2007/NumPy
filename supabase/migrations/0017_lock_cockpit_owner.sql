-- NumPy · 0017 · Lock Cockpit Telemetry RPC to owner account

create or replace function public.get_cockpit_telemetry(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid              uuid := auth.uid();
  v_days             integer := greatest(7, least(90, coalesce(p_days, 30)));
  v_tz               text := 'Asia/Kolkata';
  v_tone             text := 'roast';
  v_today            date;
  v_from             date;
  v_partner_id       uuid;
  v_water_goal       numeric := 0;
  v_steps_goal       numeric := 0;
  v_today_water      integer := 0;
  v_today_steps      integer := 0;
  v_avg_water        numeric := 0;
  v_avg_steps        numeric := 0;
  v_latest_weight    numeric;
  v_avg_sleep        numeric;
  v_avg_mood         numeric;
  v_active_days      integer := 0;
  v_habit_count      integer := 0;
  v_first_habit_date date;
  v_habit_span       integer := 1;
  v_habit_hits       integer := 0;
  v_habit_pct        numeric := 0;
  v_duo_streak       integer := 0;
  v_pokes_7d         integer := 0;
  v_pool_size        integer := 0;
  v_pool_used_15d    integer := 0;
  v_pool_fresh_pct   numeric := 100;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if lower(coalesce(auth.jwt() ->> 'email', '')) <> 'makwanakevin25@gmail.com' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(timezone, 'Asia/Kolkata'), coalesce(tone, 'roast')
    into v_tz, v_tone
  from public.profiles
  where id = v_uid;

  v_today := (now() at time zone v_tz)::date;
  v_from  := v_today - (v_days - 1);

  -- Goals
  select coalesce((select target_value from public.goals where user_id = v_uid and metric = 'water'), 0),
         coalesce((select target_value from public.goals where user_id = v_uid and metric = 'steps'), 0)
    into v_water_goal, v_steps_goal;

  -- Today live readouts
  select coalesce(sum(amount_ml), 0)::integer
    into v_today_water
  from public.water_logs
  where user_id = v_uid and log_date = v_today;

  select coalesce(steps, 0)::integer
    into v_today_steps
  from public.step_logs
  where user_id = v_uid and log_date = v_today;

  -- Rolling window averages (logged days only)
  select coalesce(avg(d_water), 0)
    into v_avg_water
  from (
    select sum(amount_ml)::numeric as d_water
    from public.water_logs
    where user_id = v_uid and log_date between v_from and v_today
    group by log_date
  ) w;

  select coalesce(avg(steps)::numeric, 0)
    into v_avg_steps
  from public.step_logs
  where user_id = v_uid and log_date between v_from and v_today and steps > 0;

  -- Latest weight (up to 90d lookback)
  select weight_kg
    into v_latest_weight
  from public.weight_logs
  where user_id = v_uid and log_date between v_today - 90 and v_today
  order by log_date desc
  limit 1;

  -- Sleep (from wellness_logs key-value table)
  select avg(value)
    into v_avg_sleep
  from public.wellness_logs
  where user_id = v_uid
    and metric = 'sleep_hours'
    and log_date between v_from and v_today
    and value > 0;

  -- Mood (1..5)
  select avg(mood)::numeric
    into v_avg_mood
  from public.mood_logs
  where user_id = v_uid and log_date between v_from and v_today;

  -- Active days count in window
  select count(distinct d)::integer
    into v_active_days
  from (
    select log_date as d from public.water_logs  where user_id = v_uid and log_date between v_from and v_today
    union
    select log_date as d from public.step_logs   where user_id = v_uid and log_date between v_from and v_today and steps > 0
    union
    select log_date as d from public.weight_logs where user_id = v_uid and log_date between v_from and v_today
    union
    select log_date as d from public.mood_logs   where user_id = v_uid and log_date between v_from and v_today
  ) a;

  -- Micro-habit completion %
  select count(*)::integer,
         coalesce(min((created_at at time zone v_tz)::date), v_today)
    into v_habit_count, v_first_habit_date
  from public.habits
  where user_id = v_uid and not archived;

  if v_habit_count > 0 then
    v_habit_span := greatest(1, least(v_days, (v_today - greatest(v_first_habit_date, v_from)) + 1));
    select count(*)::integer
      into v_habit_hits
    from public.habit_logs hl
    join public.habits h on h.id = hl.habit_id
    where hl.user_id = v_uid
      and not h.archived
      and hl.log_date between v_from and v_today;
    v_habit_pct := round(least(100, 100.0 * v_habit_hits / nullif(v_habit_count * v_habit_span, 0))::numeric, 1);
  end if;

  -- Partner link & duo streak
  select m2.user_id
    into v_partner_id
  from public.partnership_members m1
  join public.partnership_members m2
    on m2.partnership_id = m1.partnership_id
   and m2.user_id <> m1.user_id
  where m1.user_id = v_uid
  limit 1;

  if v_partner_id is not null then
    with dates as (
      select generate_series(v_today - 59, v_today, interval '1 day')::date as d
    ),
    active_both as (
      select dt.d,
             (exists (select 1 from public.water_logs w  where w.user_id  = v_uid        and w.log_date  = dt.d)
              or exists (select 1 from public.step_logs s   where s.user_id  = v_uid        and s.log_date  = dt.d and s.steps > 0)
              or exists (select 1 from public.weight_logs wt where wt.user_id = v_uid       and wt.log_date = dt.d))
             and
             (exists (select 1 from public.water_logs w  where w.user_id  = v_partner_id and w.log_date  = dt.d)
              or exists (select 1 from public.step_logs s   where s.user_id  = v_partner_id and s.log_date  = dt.d and s.steps > 0)
              or exists (select 1 from public.weight_logs wt where wt.user_id = v_partner_id and wt.log_date = dt.d)) as ok
      from dates dt
    ),
    ordered as (
      select d, ok, row_number() over (order by d desc) as rn
      from active_both
      where d < v_today or ok
    )
    select coalesce((select min(rn) - 1 from ordered where not ok), (select count(*) from ordered))::integer
      into v_duo_streak;

    select count(*)::integer
      into v_pokes_7d
    from public.partner_nudges
    where (sender_id = v_uid or receiver_id = v_uid)
      and created_at >= now() - interval '7 days';
  end if;

  -- 15-day notification rotation pool freshness for user's tone
  select count(*)::integer
    into v_pool_size
  from public.notification_templates
  where tone = v_tone and active;

  select count(distinct n.template_id)::integer
    into v_pool_used_15d
  from public.notifications n
  join public.notification_templates t on t.id = n.template_id
  where n.user_id = v_uid
    and t.tone = v_tone
    and n.created_at >= now() - interval '15 days';

  if v_pool_size > 0 then
    v_pool_fresh_pct := round(100.0 * greatest(0, v_pool_size - v_pool_used_15d) / v_pool_size, 1);
  end if;

  return jsonb_build_object(
    'window_days', v_days,
    'water_goal', v_water_goal,
    'steps_goal', v_steps_goal,
    'today_water', v_today_water,
    'today_steps', v_today_steps,
    'avg_water', round(v_avg_water),
    'avg_steps', round(v_avg_steps),
    'water_pct', case when v_water_goal > 0 then round(100.0 * v_avg_water / v_water_goal, 1) else 0 end,
    'steps_pct', case when v_steps_goal > 0 then round(100.0 * v_avg_steps / v_steps_goal, 1) else 0 end,
    'latest_weight', v_latest_weight,
    'avg_sleep', case when v_avg_sleep is not null then round(v_avg_sleep::numeric, 1) else null end,
    'avg_mood', case when v_avg_mood is not null then round(v_avg_mood::numeric, 2) else null end,
    'active_days', v_active_days,
    'consistency_pct', round(100.0 * v_active_days / nullif(v_days, 0), 1),
    'habit_count', v_habit_count,
    'habit_pct', v_habit_pct,
    'has_partner', (v_partner_id is not null),
    'duo_streak', v_duo_streak,
    'pokes_7d', v_pokes_7d,
    'pool_size', v_pool_size,
    'pool_used_15d', v_pool_used_15d,
    'pool_fresh_pct', v_pool_fresh_pct,
    'generated_at', now()
  );
end $$;

revoke all on function public.get_cockpit_telemetry(integer) from public, anon;
grant execute on function public.get_cockpit_telemetry(integer) to authenticated;