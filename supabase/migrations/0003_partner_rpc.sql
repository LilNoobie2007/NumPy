-- NumPy · 0003 · partner-code functions and account deletion
-- These are the only way to create or remove a partnership. They run as the
-- database owner (security definer) but always act on auth.uid(), never on a
-- user-supplied id.

-- 32 characters, no I/O/0/1, so codes are easy to read aloud: 32^6 ≈ 1.07 billion.
create function public.gen_invite_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes    bytea := extensions.gen_random_bytes(6);
  result   text := '';
  i        integer;
begin
  for i in 0..5 loop
    -- 256 is divisible by 32, so there is no modulo bias
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    if i = 2 then result := result || '-'; end if;
  end loop;
  return result;
end $$;

-- Make (or replace) my invite code. Valid for 2 hours.
create function public.create_invite_code()
returns table (invite_code text, invite_expires_at timestamptz)
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid       uuid := auth.uid();
  new_code  text;
  tries     integer := 0;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.partnership_members where user_id = uid) then
    raise exception 'already_linked';
  end if;

  delete from public.invite_codes where expires_at <= now();
  delete from public.invite_codes where creator_id = uid;   -- regenerate = replace

  loop
    new_code := public.gen_invite_code();
    begin
      insert into public.invite_codes (creator_id, code, expires_at)
      values (uid, new_code, now() + interval '2 hours');
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 5 then raise exception 'try_again'; end if;
    end;
  end loop;

  return query
    select c.code, c.expires_at from public.invite_codes c where c.creator_id = uid;
end $$;

-- Cancel my live code.
create function public.revoke_invite_code() returns void
language sql security definer set search_path = public as $$
  delete from public.invite_codes where creator_id = auth.uid();
$$;

-- Use someone's code. Returns a status string instead of raising, so that
-- failed attempts are still recorded (an exception would roll the record back).
--   ok | invalid | rate_limited | already_linked | own_code | not_authenticated
-- "invalid" covers wrong, expired and already-used codes alike, so nothing leaks.
create function public.redeem_invite_code(p_code text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid     uuid := auth.uid();
  norm    text;
  inv     public.invite_codes%rowtype;
  new_pid uuid;
begin
  if uid is null then return 'not_authenticated'; end if;

  delete from public.invite_attempts where attempted_at < now() - interval '1 day';
  delete from public.invite_codes where expires_at <= now();

  if exists (select 1 from public.partnership_members where user_id = uid) then
    return 'already_linked';
  end if;

  -- 5 wrong guesses per user per 15 min, plus a global circuit breaker.
  if (select count(*) from public.invite_attempts
        where user_id = uid and attempted_at > now() - interval '15 minutes') >= 5
     or (select count(*) from public.invite_attempts
        where attempted_at > now() - interval '10 minutes') >= 200 then
    return 'rate_limited';
  end if;

  norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if norm !~ '^[A-HJ-NP-Z2-9]{6}$' then
    insert into public.invite_attempts (user_id) values (uid);
    return 'invalid';
  end if;
  norm := substr(norm, 1, 3) || '-' || substr(norm, 4, 3);

  select * into inv from public.invite_codes where code = norm for update;
  if not found then
    insert into public.invite_attempts (user_id) values (uid);
    return 'invalid';
  end if;

  if inv.creator_id = uid then return 'own_code'; end if;

  if exists (select 1 from public.partnership_members where user_id = inv.creator_id) then
    delete from public.invite_codes where creator_id = inv.creator_id;
    return 'invalid';
  end if;

  insert into public.partnerships default values returning id into new_pid;
  insert into public.partnership_members (user_id, partnership_id)
  values (inv.creator_id, new_pid), (uid, new_pid);

  -- single use: burn the code, and any code the redeemer had open
  delete from public.invite_codes where creator_id in (inv.creator_id, uid);
  return 'ok';

exception when unique_violation then
  return 'already_linked';
end $$;

-- End the partnership. Each person keeps their own data.
create function public.unlink_partner() returns void
language sql security definer set search_path = public as $$
  delete from public.partnerships
  where id = (select partnership_id from public.partnership_members where user_id = auth.uid());
$$;

-- The only profile fields a partner may see. Left join: the partner may not
-- have finished onboarding yet, in which case partner_name is null.
create function public.get_partner_profile()
returns table (partner_id uuid, partner_name text, partner_tracks_periods boolean, linked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m2.user_id, p.name, coalesce(p.tracks_periods, false), pt.created_at
  from public.partnership_members m1
  join public.partnership_members m2
    on m2.partnership_id = m1.partnership_id and m2.user_id <> m1.user_id
  join public.partnerships pt on pt.id = m1.partnership_id
  left join public.profiles p on p.id = m2.user_id
  where m1.user_id = auth.uid();
$$;

-- Permanent account deletion. Everything cascades from auth.users.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  delete from auth.users where id = auth.uid();
end $$;

-- ───────────────────────── who may call what ─────────────────────────
-- Functions are executable by everyone by default. Close that: signed-in users only.
revoke execute on function
  public.gen_invite_code(),
  public.create_invite_code(),
  public.revoke_invite_code(),
  public.redeem_invite_code(text),
  public.unlink_partner(),
  public.get_partner_profile(),
  public.delete_my_account(),
  public.my_partner(),
  public.partner_can_see(uuid, text)
from public, anon;

-- Internal helper: only create_invite_code() needs it, and that runs as the owner.
revoke execute on function public.gen_invite_code() from authenticated;

grant execute on function
  public.create_invite_code(),
  public.revoke_invite_code(),
  public.redeem_invite_code(text),
  public.unlink_partner(),
  public.get_partner_profile(),
  public.delete_my_account(),
  public.my_partner(),
  public.partner_can_see(uuid, text)
to authenticated;
