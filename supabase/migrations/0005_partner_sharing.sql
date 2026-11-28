-- NumPy · 0005 · let a person see which of their partner's metrics are shared with them
-- Run after 0004.
--
-- Row security already hides data a partner hasn't shared, but then "nothing shared" and "nothing
-- logged yet" look identical. share_settings itself stays private to its owner, so this function
-- returns only the yes/no per metric, and only for the caller's own partner.

create function public.get_partner_sharing()
returns table (metric text, visible boolean)
language sql stable security definer set search_path = public as $$
  select m.metric, public.partner_can_see(p.pid, m.metric)
  from (select public.my_partner() as pid) p
  cross join (values ('weight'), ('water'), ('steps'), ('mood'), ('food'), ('periods'), ('wellness')) as m(metric)
  where p.pid is not null;
$$;

revoke execute on function public.get_partner_sharing() from public, anon;
grant execute on function public.get_partner_sharing() to authenticated;
