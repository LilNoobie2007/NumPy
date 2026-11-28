-- NumPy · 0002 · Row Level Security
-- Default stance: nobody can read or write anything unless a policy allows it.

-- ───────────────────────── helpers ─────────────────────────
-- The current user's partner (or null). Security definer so it can read
-- partnership_members, whose own policy only exposes the caller's row.
create function public.my_partner() returns uuid
language sql stable security definer set search_path = public as $$
  select m2.user_id
  from public.partnership_members m1
  join public.partnership_members m2
    on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
  where m1.user_id = auth.uid()
  limit 1;
$$;

-- True when p_owner is my partner AND has allowed that metric to be shared.
-- No share_settings row = shared, except periods (opt-in with consent).
create function public.partner_can_see(p_owner uuid, p_metric text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_owner is not null
     and p_owner = public.my_partner()
     and coalesce(
           (select s.visible_to_partner
              from public.share_settings s
             where s.owner_id = p_owner and s.metric = p_metric),
           p_metric <> 'periods'
         );
$$;

-- ───────────────────────── profiles ─────────────────────────
alter table public.profiles enable row level security;
create policy "profiles: read own"   on public.profiles for select using (id = (select auth.uid()));
create policy "profiles: insert own" on public.profiles for insert with check (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- A partner never reads this table directly (it holds dob and height).
-- They get name only, through get_partner_profile() in 0003.

-- ───────────────────────── goals ─────────────────────────
alter table public.goals enable row level security;
create policy "goals: read own or shared" on public.goals for select
  using (user_id = (select auth.uid()) or public.partner_can_see(user_id, metric));
create policy "goals: insert own" on public.goals for insert with check (user_id = (select auth.uid()));
create policy "goals: update own" on public.goals for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "goals: delete own" on public.goals for delete using (user_id = (select auth.uid()));

-- ───────────────────────── log tables ─────────────────────────
-- Same five policies on every log table: the owner has full control, the
-- partner can only read, and only metrics the owner shares.
do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('weight_logs',   'weight'),
      ('water_logs',    'water'),
      ('step_logs',     'steps'),
      ('mood_logs',     'mood'),
      ('food_logs',     'food'),
      ('period_logs',   'periods'),
      ('wellness_logs', 'wellness')
    ) as v(tbl, metric)
  loop
    execute format('alter table public.%I enable row level security', t.tbl);
    execute format(
      'create policy "read own or shared" on public.%I for select
         using (user_id = (select auth.uid()) or public.partner_can_see(user_id, %L))',
      t.tbl, t.metric);
    execute format(
      'create policy "insert own" on public.%I for insert with check (user_id = (select auth.uid()))',
      t.tbl);
    execute format(
      'create policy "update own" on public.%I for update
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t.tbl);
    execute format(
      'create policy "delete own" on public.%I for delete using (user_id = (select auth.uid()))',
      t.tbl);
  end loop;
end $$;

-- ───────────────────────── partner tables ─────────────────────────
-- No insert/update/delete policies: only the security-definer RPCs in 0003 may change these.
alter table public.partnerships enable row level security;
alter table public.partnership_members enable row level security;
alter table public.invite_codes enable row level security;
alter table public.invite_attempts enable row level security;  -- no policies = no access

create policy "members: read own row" on public.partnership_members for select
  using (user_id = (select auth.uid()));

create policy "partnerships: read mine" on public.partnerships for select
  using (exists (
    select 1 from public.partnership_members m
    where m.partnership_id = partnerships.id and m.user_id = (select auth.uid())
  ));

-- The creator can see their own live code (so the app can show it again);
-- nobody else can read the table, so codes can only be guessed via redeem_invite_code().
create policy "invite: creator reads own" on public.invite_codes for select
  using (creator_id = (select auth.uid()));

-- ───────────────────────── share settings ─────────────────────────
alter table public.share_settings enable row level security;
create policy "share: read own"   on public.share_settings for select using (owner_id = (select auth.uid()));
create policy "share: insert own" on public.share_settings for insert with check (owner_id = (select auth.uid()));
create policy "share: update own" on public.share_settings for update
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "share: delete own" on public.share_settings for delete using (owner_id = (select auth.uid()));

-- ───────────────────────── notifications ─────────────────────────
alter table public.push_subscriptions enable row level security;
create policy "push: read own"   on public.push_subscriptions for select using (user_id = (select auth.uid()));
create policy "push: insert own" on public.push_subscriptions for insert with check (user_id = (select auth.uid()));
create policy "push: delete own" on public.push_subscriptions for delete using (user_id = (select auth.uid()));

alter table public.notification_prefs enable row level security;
create policy "prefs: read own"   on public.notification_prefs for select using (user_id = (select auth.uid()));
create policy "prefs: insert own" on public.notification_prefs for insert with check (user_id = (select auth.uid()));
create policy "prefs: update own" on public.notification_prefs for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "prefs: delete own" on public.notification_prefs for delete using (user_id = (select auth.uid()));

alter table public.notification_templates enable row level security;
create policy "templates: read all" on public.notification_templates for select to authenticated using (true);

alter table public.notifications enable row level security;
create policy "notifications: read own"   on public.notifications for select using (user_id = (select auth.uid()));
create policy "notifications: update own" on public.notifications for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: delete own" on public.notifications for delete using (user_id = (select auth.uid()));
-- Rows are created by the scheduled Edge Function using the service role.
-- Users may only mark them read: restrict updates to one column.
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ───────────────────────── lock out anonymous visitors ─────────────────────────
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
