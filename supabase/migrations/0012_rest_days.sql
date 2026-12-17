-- NumPy · 0012 · Rest / recovery days (streak freeze) + adaptive cycle goal preference

create table if not exists public.rest_days (
  user_id    uuid not null references auth.users (id) on delete cascade,
  log_date   date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, log_date)
);

alter table public.rest_days enable row level security;

create policy rest_days_select_own on public.rest_days
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy rest_days_insert_own on public.rest_days
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy rest_days_delete_own on public.rest_days
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy rest_days_select_partner on public.rest_days
  for select to authenticated
  using (
    exists (
      select 1
      from public.partnership_members m1
      join public.partnership_members m2
        on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
      where m1.user_id = (select auth.uid()) and m2.user_id = rest_days.user_id
    )
  );

create trigger rest_days_no_future
  before insert or update on public.rest_days
  for each row execute function public.reject_future_date('log_date');

alter table public.profiles
  add column if not exists adaptive_cycle_goals boolean not null default true;