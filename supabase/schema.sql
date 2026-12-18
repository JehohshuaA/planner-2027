-- Paste this into Supabase > SQL Editor > Run. Safe to run more than once.
create table if not exists public.entries (
  user_id   uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  key       text   not null check (char_length(key) <= 200),
  value     jsonb  check (pg_column_size(value) < 100000),
  ts        bigint not null,
  synced_at timestamptz not null default clock_timestamp(),
  primary key (user_id, key)
);
create index if not exists entries_sync on public.entries (user_id, synced_at);

-- Each person can only see and change their own rows.
alter table public.entries enable row level security;
drop policy if exists "own rows: read" on public.entries;
drop policy if exists "own rows: add" on public.entries;
drop policy if exists "own rows: change" on public.entries;
create policy "own rows: read"   on public.entries for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: add"    on public.entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: change" on public.entries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.entries from anon;
grant select, insert, update on public.entries to authenticated;

-- A device that was offline must not overwrite something newer.
create or replace function public.entries_keep_newest() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.ts < old.ts then return null; end if;
  new.synced_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists entries_keep_newest on public.entries;
create trigger entries_keep_newest before insert or update on public.entries
  for each row execute function public.entries_keep_newest();

-- Lets a signed-in person delete their own account. Their entries go with it (on delete cascade).
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
