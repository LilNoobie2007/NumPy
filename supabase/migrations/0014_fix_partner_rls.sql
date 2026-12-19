-- NumPy · 0014 · Fix partner RLS checks using SECURITY DEFINER helper

create or replace function public.is_my_partner(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.partnership_members m1
    join public.partnership_members m2
      on m2.partnership_id = m1.partnership_id
     and m2.user_id <> m1.user_id
    where m1.user_id = auth.uid()
      and m2.user_id = p_other
  );
$$;

grant execute on function public.is_my_partner(uuid) to authenticated;

drop policy if exists partner_nudges_insert_partner on public.partner_nudges;
create policy partner_nudges_insert_partner on public.partner_nudges
  for insert to authenticated
  with check (
    (select auth.uid()) = sender_id
    and public.is_my_partner(receiver_id)
  );

drop policy if exists habits_select_partner on public.habits;
create policy habits_select_partner on public.habits
  for select to authenticated
  using (public.is_my_partner(user_id));

drop policy if exists habit_logs_select_partner on public.habit_logs;
create policy habit_logs_select_partner on public.habit_logs
  for select to authenticated
  using (public.is_my_partner(user_id));