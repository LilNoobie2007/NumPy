-- NumPy · 0009 · Lock function search_path and revoke anon/PUBLIC execute on public functions

do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('alter function %s set search_path = public, pg_temp', fn.sig);
    execute format('revoke execute on function %s from public, anon', fn.sig);
    execute format('grant execute on function %s to authenticated, service_role', fn.sig);
  end loop;
end
$$;

grant execute on all functions in schema public to supabase_auth_admin;