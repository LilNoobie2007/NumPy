-- NumPy · 0006 · notifications
-- Run after 0005. Adds: message library, reminder scheduling (pg_cron), goal-completion
-- messages, and push subscription handling. Sending push itself is done by the one Edge
-- Function in supabase/functions/notify (see README).
--
-- Principles: reminders only go to people who turned on push, only when the thing is not
-- already done, only outside quiet hours, once per category per day. Roasts are about
-- habits, never about bodies. Everything is pruned after 30 days to keep stored data small.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net  with schema extensions;

-- ───────────────────────── columns ─────────────────────────
alter table public.notifications
  add column kind       text not null default 'reminder' check (kind in ('reminder', 'congrats', 'partner', 'test')),
  add column push       boolean not null default false,   -- true = also send as a push
  add column pushed_at  timestamptz,                      -- set when picked up for sending
  add column dedupe_key text;                             -- stops the same message twice

create unique index notifications_dedupe on public.notifications (user_id, dedupe_key);
create index notifications_created on public.notifications (created_at);
create index notifications_to_push on public.notifications (created_at) where push and pushed_at is null;

-- Times a reminder is due when the person hasn't chosen their own (local time).
create function public.default_reminder_time(p_category text) returns time
language sql immutable as $$
  select (case p_category
    when 'weight' then '07:30'
    when 'water'  then '11:00'
    when 'food'   then '13:30'
    when 'steps'  then '18:00'
    when 'period' then '20:00'
    when 'mood'   then '21:00'
  end)::time;
$$;

-- True when t falls inside quiet hours. Handles overnight windows like 22:00 to 07:00.
create function public.in_quiet_hours(t time, q_start time, q_end time) returns boolean
language sql immutable as $$
  select case
    when q_start = q_end then false
    when q_start < q_end then t >= q_start and t < q_end
    else t >= q_start or t < q_end
  end;
$$;

-- ───────────────────────── reminders ─────────────────────────
-- Called every 5 minutes. A reminder is due from its time until 2 hours later, so a late
-- run or a phone that was off doesn't produce a stale message hours afterwards.
create function public.generate_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  r        record;
  made     integer := 0;
  cur      numeric;
  goal     numeric;
  left_txt text;
  tpl      text;
  msg      text;
  nowt     time;
begin
  for r in
    select p.id, p.name, p.tone, p.tracks_periods, p.quiet_start, p.quiet_end,
           (now() at time zone p.timezone)       as local_ts,
           (now() at time zone p.timezone)::date as local_date,
           cat.category,
           coalesce(pr.preferred_time, public.default_reminder_time(cat.category)) as due_time
    from public.profiles p
    cross join (values ('water'), ('steps'), ('weight'), ('food'), ('mood'), ('period')) as cat(category)
    left join public.notification_prefs pr on pr.user_id = p.id and pr.category = cat.category
    where p.onboarding_done
      and coalesce(pr.enabled, true)
      and exists (select 1 from public.push_subscriptions s where s.user_id = p.id)
  loop
    nowt := r.local_ts::time;
    continue when public.in_quiet_hours(nowt, r.quiet_start, r.quiet_end);
    continue when extract(epoch from nowt) < extract(epoch from r.due_time);
    continue when extract(epoch from nowt) >= extract(epoch from r.due_time) + 7200;

    left_txt := '';
    if r.category = 'water' then
      select coalesce(sum(amount_ml), 0) into cur from public.water_logs where user_id = r.id and log_date = r.local_date;
      select target_value into goal from public.goals where user_id = r.id and metric = 'water';
      continue when goal is null or cur >= goal;
      left_txt := (goal - cur)::integer::text || ' ml';
    elsif r.category = 'steps' then
      select coalesce(sum(steps), 0) into cur from public.step_logs where user_id = r.id and log_date = r.local_date;
      select target_value into goal from public.goals where user_id = r.id and metric = 'steps';
      continue when goal is null or cur >= goal;
      left_txt := (goal - cur)::integer::text || ' steps';
    elsif r.category = 'weight' then
      continue when exists (select 1 from public.weight_logs where user_id = r.id and log_date = r.local_date);
    elsif r.category = 'food' then
      continue when exists (select 1 from public.food_logs where user_id = r.id and log_date = r.local_date);
    elsif r.category = 'mood' then
      continue when exists (select 1 from public.mood_logs where user_id = r.id and log_date = r.local_date);
    elsif r.category = 'period' then
      -- only a nudge to close a period that is still open
      continue when not r.tracks_periods;
      continue when not exists (
        select 1 from public.period_logs
        where user_id = r.id and end_date is null
          and start_date <= r.local_date and start_date >= r.local_date - 14
      );
    end if;

    select body into tpl from public.notification_templates
    where category = r.category and tone = r.tone and active
    order by random() limit 1;
    continue when tpl is null;

    msg := replace(replace(tpl, '{name}', r.name), '{left}', left_txt);
    continue when msg like '%{%';   -- a placeholder we couldn't fill: send nothing rather than nonsense

    insert into public.notifications (user_id, category, kind, body, push, dedupe_key)
    values (r.id, r.category, 'reminder', msg, true, 'r:' || r.category || ':' || r.local_date)
    on conflict (user_id, dedupe_key) do nothing;
    if found then made := made + 1; end if;
  end loop;
  return made;
end $$;

-- ───────────────────────── goal completion ─────────────────────────
-- Writes a congrats line for the person, and (if the partner allows) a heads-up for their partner.
create function public.notify_goal_done(p_user uuid, p_metric text, p_key text) returns void
language plpgsql security definer set search_path = public as $$
declare
  me       public.profiles;
  other_id uuid;
  other    public.profiles;
  tpl      text;
begin
  select * into me from public.profiles where id = p_user;
  if not found then return; end if;

  select body into tpl from public.notification_templates
  where category = 'goals' and tone = me.tone and active order by random() limit 1;
  if tpl is not null then
    insert into public.notifications (user_id, category, kind, body, push, dedupe_key)
    values (p_user, 'goals', 'congrats', replace(replace(tpl, '{name}', me.name), '{goal}', p_metric), false, 'c:' || p_key)
    on conflict (user_id, dedupe_key) do nothing;
  end if;

  -- partner heads-up: only when they are linked, the metric is shared, and they want these
  select m2.user_id into other_id
  from public.partnership_members m1
  join public.partnership_members m2 on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
  where m1.user_id = p_user;
  if other_id is null then return; end if;

  if not coalesce((select visible_to_partner from public.share_settings where owner_id = p_user and metric = p_metric), true) then return; end if;
  if not coalesce((select enabled from public.notification_prefs where user_id = other_id and category = 'partner'), true) then return; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = other_id) then return; end if;

  select * into other from public.profiles where id = other_id;
  if not found or not other.onboarding_done then return; end if;

  select body into tpl from public.notification_templates
  where category = 'partner' and tone = other.tone and active order by random() limit 1;
  if tpl is null then return; end if;

  insert into public.notifications (user_id, category, kind, body, push, dedupe_key)
  values (other_id, 'partner', 'partner',
          replace(replace(replace(tpl, '{name}', other.name), '{partner}', me.name), '{goal}', p_metric),
          true, 'p:' || p_user::text || ':' || p_key)
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create function public.on_water_logged() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date;
  total numeric;
  goal  numeric;
begin
  select (now() at time zone timezone)::date into today from public.profiles where id = new.user_id;
  if today is null or new.log_date <> today then return new; end if;   -- backfilled days stay quiet
  select target_value into goal from public.goals where user_id = new.user_id and metric = 'water';
  if goal is null then return new; end if;
  select sum(amount_ml) into total from public.water_logs where user_id = new.user_id and log_date = new.log_date;
  if total >= goal then
    begin perform public.notify_goal_done(new.user_id, 'water', 'water:' || new.log_date); exception when others then null; end;
  end if;
  return new;
end $$;

create function public.on_steps_logged() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date;
  goal  numeric;
begin
  select (now() at time zone timezone)::date into today from public.profiles where id = new.user_id;
  if today is null or new.log_date <> today then return new; end if;
  select target_value into goal from public.goals where user_id = new.user_id and metric = 'steps';
  if goal is not null and new.steps >= goal then
    begin perform public.notify_goal_done(new.user_id, 'steps', 'steps:' || new.log_date); exception when others then null; end;
  end if;
  return new;
end $$;

-- Weight: fires once per target, when the latest weigh-in reaches it from where they started.
create function public.on_weight_logged() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date;
  g     public.goals;
begin
  select (now() at time zone timezone)::date into today from public.profiles where id = new.user_id;
  if today is null or new.log_date <> today then return new; end if;
  select * into g from public.goals where user_id = new.user_id and metric = 'weight';
  if not found or g.start_value is null or g.start_value = g.target_value then return new; end if;
  if (g.start_value > g.target_value and new.weight_kg <= g.target_value)
     or (g.start_value < g.target_value and new.weight_kg >= g.target_value) then
    begin perform public.notify_goal_done(new.user_id, 'weight', 'weight:' || g.target_value); exception when others then null; end;
  end if;
  return new;
end $$;

create trigger water_logs_notify  after insert                     on public.water_logs  for each row execute function public.on_water_logged();
create trigger step_logs_notify   after insert or update of steps  on public.step_logs   for each row execute function public.on_steps_logged();
create trigger weight_logs_notify after insert or update of weight_kg on public.weight_logs for each row execute function public.on_weight_logged();

-- ───────────────────────── push subscriptions ─────────────────────────
-- An upsert that also moves a browser to whoever is signed in now (a shared phone, a new
-- account). Keeps the 5 newest per person.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or char_length(p_p256dh) not between 20 and 200 or char_length(p_auth) not between 8 and 100 then
    raise exception 'invalid_subscription' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();

  delete from public.push_subscriptions
  where user_id = auth.uid()
    and id not in (select id from public.push_subscriptions where user_id = auth.uid() order by created_at desc limit 5);
end $$;

-- ───────────────────────── schedule ─────────────────────────
-- Every 5 minutes: make due reminders, then ask the Edge Function to send whatever is waiting.
-- The function's address and secret live in Vault (set in the README), never in this file.
create function public.tick_notifications() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  fn_url text;
  secret text;
begin
  perform public.generate_reminders();

  if exists (select 1 from public.notifications where push and pushed_at is null and created_at > now() - interval '1 day') then
    select decrypted_secret into fn_url from vault.decrypted_secrets where name = 'notify_function_url';
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'notify_secret';
    if fn_url is not null and secret is not null then
      perform net.http_post(
        url := fn_url,
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret),
        body := '{}'::jsonb,
        timeout_milliseconds := 10000
      );
    end if;
  end if;

  -- tidy up once a night (about 02:30 India time)
  if extract(hour from now() at time zone 'UTC') = 21 and extract(minute from now() at time zone 'UTC') < 5 then
    delete from public.notifications where created_at < now() - interval '30 days';
  end if;
end $$;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'numpy-notify') then
    perform cron.unschedule('numpy-notify');
  end if;
  perform cron.schedule('numpy-notify', '*/5 * * * *', 'select public.tick_notifications()');
end $$;

-- Only the database itself (cron) and the triggers may run these.
revoke all on function public.generate_reminders()           from public, anon, authenticated;
revoke all on function public.tick_notifications()           from public, anon, authenticated;
revoke all on function public.notify_goal_done(uuid, text, text) from public, anon, authenticated;
revoke all on function public.on_water_logged()              from public, anon, authenticated;
revoke all on function public.on_steps_logged()              from public, anon, authenticated;
revoke all on function public.on_weight_logged()             from public, anon, authenticated;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Reminder times can't be set to a nonsense value.
alter table public.notification_prefs
  add constraint prefs_time_sane check (preferred_time is null or preferred_time between '05:00' and '23:30');

-- ───────────────────────── message library ─────────────────────────
-- {name} you, {partner} your partner, {left} what's left to do, {goal} water/steps/weight.
-- Rule for every line: tease the habit, never the body.
insert into public.notification_templates (category, tone, body)
select v.category, v.tone, v.body
from (values
  -- water · roast
  ('water','roast',$$Your water bottle called, {name}. It said it feels like a decorative item. {left} to go.$$),
  ('water','roast',$${name}, plants get watered more consistently than you. {left} left today.$$),
  ('water','roast',$$Hydration check, {name}: your bottle is judging you quietly. {left} to go.$$),
  ('water','roast',$$Coffee is not water, {name}. Nice try though. {left} still pending.$$),
  ('water','roast',$${name}, your kidneys sent a strongly worded email. Sip up, {left} left.$$),
  ('water','roast',$$Out for delivery: your water goal. ETA depends entirely on you, {name}. {left} to go.$$),
  -- water · gentle
  ('water','gentle',$$A glass of water would feel good right about now, {name}. {left} to go.$$),
  ('water','gentle',$$Small sips count, {name}. You have {left} left for today.$$),
  ('water','gentle',$$Quick water break? Your day will thank you, {name}. {left} left.$$),
  ('water','gentle',$$Hey {name}, a gentle reminder to hydrate. {left} to reach your goal.$$),
  ('water','gentle',$$You're doing fine, {name}. Add a glass of water and you're closer: {left} left.$$),
  ('water','gentle',$$Fill the bottle, {name}, and take it with you. {left} to go today.$$),
  -- steps · roast
  ('steps','roast',$${name}, your step count is on a work-from-home schedule. {left} to go.$$),
  ('steps','roast',$$The couch has been getting all your attention, {name}. {left} still to walk.$$),
  ('steps','roast',$$Your shoes are asking if they still live here, {name}. {left} to go.$$),
  ('steps','roast',$${name}, the lift is not a cardio plan. {left} left today.$$),
  ('steps','roast',$$Even your phone is bored of being carried around the house, {name}. {left} to go.$$),
  ('steps','roast',$$Your step goal is playing hard to get. Go chase it, {name}: {left}.$$),
  -- steps · gentle
  ('steps','gentle',$$A short walk would do you good, {name}. {left} to go.$$),
  ('steps','gentle',$$Fresh air and a few laps, {name}? {left} left to reach your goal.$$),
  ('steps','gentle',$$You can still get there, {name}. A walk after dinner covers a lot. {left} to go.$$),
  ('steps','gentle',$$Stretch your legs, {name}. {left} left for today.$$),
  ('steps','gentle',$$Even ten minutes of walking helps, {name}. You have {left} to go.$$),
  ('steps','gentle',$$Evening walk time, {name}? {left} to your goal.$$),
  -- weight · roast
  ('weight','roast',$$The scale is feeling ignored, {name}. Step on it, it won't judge. Much.$$),
  ('weight','roast',$$Good morning {name}. Your weigh-in is waiting and it's very punctual about it.$$),
  ('weight','roast',$${name}, logging your weight takes ten seconds. You've spent longer choosing a playlist.$$),
  ('weight','roast',$$Weigh-in o'clock, {name}. Numbers are just numbers. Log it and move on with your day.$$),
  ('weight','roast',$${name}, the scale has no opinions. It just does maths. Log today's number.$$),
  ('weight','roast',$${name}, the scale has been staring at the door all morning. Go say hi.$$),
  -- weight · gentle
  ('weight','gentle',$$Good morning {name}. A quick weigh-in keeps your progress honest and your trend clear.$$),
  ('weight','gentle',$$Morning weigh-in time, {name}. One number, no pressure.$$),
  ('weight','gentle',$$A regular weigh-in shows the trend, not the noise. Log today's, {name}?$$),
  ('weight','gentle',$$Hey {name}, got a minute for a weigh-in? It all adds up to a clearer picture.$$),
  ('weight','gentle',$$Today's weight isn't a verdict, {name}. It's just one more dot on your chart.$$),
  ('weight','gentle',$$Start the day with a quick weigh-in, {name}. Then get on with it.$$),
  -- food · roast
  ('food','roast',$${name}, it's past lunch and your food log is emptier than the office fridge. Add a meal.$$),
  ('food','roast',$$Did you eat or are you running on meetings and chai, {name}? Log lunch either way.$$),
  ('food','roast',$$Your stomach filed a complaint, {name}. Eat something, then log it.$$),
  ('food','roast',$$Lunch sounds like a good idea, {name}. So does telling NumPy about it.$$),
  ('food','roast',$${name}, a skipped meal is still a log. Be honest, the app won't judge.$$),
  ('food','roast',$$It's lunchtime and your log says "nothing", {name}. Either you forgot to log or you forgot to eat. Fix one.$$),
  -- food · gentle
  ('food','gentle',$$Lunch time, {name}. Take a proper break and log what you eat.$$),
  ('food','gentle',$$Have you eaten, {name}? A small meal makes the afternoon easier. Log it when you can.$$),
  ('food','gentle',$$A quick food log helps you see your day, {name}. Add today's meals.$$),
  ('food','gentle',$$Don't forget to eat, {name}. And to log it afterwards.$$),
  ('food','gentle',$$Midday check-in, {name}. What did you have so far?$$),
  ('food','gentle',$$Eat something good today, {name}, then jot it down.$$),
  -- mood · roast
  ('mood','roast',$${name}, you've had a whole day of feelings and logged none of them. Tell us.$$),
  ('mood','roast',$$How was today, {name}? One tap. It's less effort than doomscrolling.$$),
  ('mood','roast',$$Mood log is empty, {name}. Mysterious. Intriguing. Please fix.$$),
  ('mood','roast',$${name}, your mood deserves better than "fine". Pick a face.$$),
  ('mood','roast',$$End-of-day roll call: sleepy, stressed or surprisingly fine, {name}? Log it.$$),
  ('mood','roast',$$You've logged water, steps and everything but how you feel, {name}. Priorities.$$),
  -- mood · gentle
  ('mood','gentle',$$How are you feeling today, {name}? A tap is enough.$$),
  ('mood','gentle',$$Take a moment to check in with yourself, {name}. How was today?$$),
  ('mood','gentle',$$Before you wind down, {name}: how did today feel?$$),
  ('mood','gentle',$$A small check-in for the day, {name}. Pick the face that fits.$$),
  ('mood','gentle',$$Your feelings count too, {name}. Log how today went.$$),
  ('mood','gentle',$$Evening, {name}. How are you doing, really?$$),
  -- period · roast
  ('period','roast',$${name}, is your period still going? If it's done, add the end date so your log stays right.$$),
  ('period','roast',$$Period log still says "ongoing", {name}. If that's outdated, close it.$$),
  ('period','roast',$$Quick one, {name}: has your period ended? Your calendar is waiting to know.$$),
  ('period','roast',$${name}, your period entry is still open. Please tell it the story has ended.$$),
  ('period','roast',$$Still on? Or done? Your log needs closure, {name}.$$),
  ('period','roast',$$Open period log detected, {name}. Add the end date when you're ready.$$),
  -- period · gentle
  ('period','gentle',$$Hi {name}. If your period has ended, you can add the end date. If not, take it easy.$$),
  ('period','gentle',$$Checking in, {name}. How are you feeling? Update your period log when you can.$$),
  ('period','gentle',$$Your period is still marked as ongoing, {name}. Update it whenever it ends.$$),
  ('period','gentle',$$Be kind to yourself today, {name}. And close the period log when it's over.$$),
  ('period','gentle',$$A gentle nudge, {name}: add the end date when your period finishes.$$),
  ('period','gentle',$$Rest if you need to, {name}. Update your period log when you're ready.$$),
  -- goals · roast
  ('goals','roast',$${name}, {goal} goal done. Who are you and what did you do with the person who skips things?$$),
  ('goals','roast',$$Look at you, {name}, finishing the {goal} goal like it was never in doubt. Take a bow.$$),
  ('goals','roast',$${goal} goal: done. Your future self just sent a thank-you note, {name}.$$),
  ('goals','roast',$$Okay {name}, we're impressed. The {goal} goal is complete. Don't let it go to your head.$$),
  ('goals','roast',$${name} said they'd do it and then actually did it. {goal} goal complete.$$),
  -- goals · gentle
  ('goals','gentle',$$You did it, {name}. Your {goal} goal is complete. Well done.$$),
  ('goals','gentle',$${goal} goal reached, {name}. That's real progress, enjoy it.$$),
  ('goals','gentle',$$Goal complete, {name}. Your {goal} goal is done for today.$$),
  ('goals','gentle',$$Nicely done, {name}. The {goal} goal is checked off.$$),
  ('goals','gentle',$$Proud of you, {name}. {goal} goal done.$$),
  -- partner · roast
  ('partner','roast',$${partner} just finished their {goal} goal. Your move, {name}.$$),
  ('partner','roast',$$Just so you know, {name}: {partner} hit their {goal} goal. No pressure. A little pressure.$$),
  ('partner','roast',$${partner} completed the {goal} goal already. Time to match the energy, {name}.$$),
  ('partner','roast',$${partner} is winning today's {goal} round. {name}, are you going to allow that?$$),
  -- partner · gentle
  ('partner','gentle',$${partner} just reached their {goal} goal. Send them a cheer, {name}.$$),
  ('partner','gentle',$$Good news, {name}: {partner} completed their {goal} goal today.$$),
  ('partner','gentle',$${partner} hit their {goal} goal. A nice moment to say well done, {name}.$$),
  ('partner','gentle',$${partner} finished their {goal} goal. Celebrate with them, {name}.$$)
) as v(category, tone, body)
where not exists (select 1 from public.notification_templates);
