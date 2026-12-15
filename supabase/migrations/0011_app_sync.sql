-- NumPy · 0011 · App Sync personal webhook tokens
-- Enables zero-cost automated health sync from iOS Apple Shortcuts and Android Health Connect bridges.
-- Only the SHA-256 hash is stored; raw keys are shown once on generation.

create table if not exists public.sync_tokens (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  token_hash     text not null unique,
  token_preview  text not null check (char_length(token_preview) <= 24),
  last_synced_at timestamptz,
  last_source    text check (char_length(last_source) <= 40),
  last_summary   text check (char_length(last_summary) <= 160),
  created_at     timestamptz not null default now()
);

alter table public.sync_tokens enable row level security;

create policy sync_tokens_select_own on public.sync_tokens
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy sync_tokens_delete_own on public.sync_tokens
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Generates (or rotates) a personal sync key and returns the raw key once.
create or replace function public.rotate_sync_token() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid       uuid := auth.uid();
  raw_token text;
  hashed    text;
  preview   text;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  raw_token := 'npy_' || encode(gen_random_bytes(24), 'hex');
  hashed    := encode(digest(convert_to(raw_token, 'utf8'), 'sha256'), 'hex');
  preview   := 'npy_••••' || right(raw_token, 4);

  insert into public.sync_tokens (user_id, token_hash, token_preview, created_at)
  values (uid, hashed, preview, now())
  on conflict (user_id) do update
    set token_hash = excluded.token_hash,
        token_preview = excluded.token_preview,
        created_at = now();

  return raw_token;
end $$;

revoke all on function public.rotate_sync_token() from public, anon;
grant execute on function public.rotate_sync_token() to authenticated;