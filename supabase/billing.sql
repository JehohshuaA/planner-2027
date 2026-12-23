-- Paid plans. Run this after schema.sql: Supabase > SQL Editor > paste > Run. Safe to run more than once.

-- One row per paying person. Only the Paystack webhook (server side) writes here.
create table if not exists public.subscriptions (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  plan              text not null check (plan in ('monthly', 'yearly')),
  status            text not null default 'active',
  paid_until        timestamptz not null,
  customer_code     text,
  subscription_code text,
  updated_at        timestamptz not null default now()
);
create index if not exists subscriptions_customer on public.subscriptions (customer_code);
alter table public.subscriptions enable row level security;
drop policy if exists "own subscription: read" on public.subscriptions;
create policy "own subscription: read" on public.subscriptions for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

-- Paid up, with 3 days' grace for a renewal that's a little late.
create or replace function public.is_subscriber() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions where user_id = auth.uid() and paid_until > now() - interval '3 days');
$$;
revoke all on function public.is_subscriber() from public, anon;
grant execute on function public.is_subscriber() to authenticated;

-- The topic list lives here, readable only by subscribers. Fill it with private/topics.sql (see README).
create table if not exists public.content (
  id         text primary key,
  body       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.content enable row level security;
drop policy if exists "subscribers: read" on public.content;
create policy "subscribers: read" on public.content for select to authenticated using ((select public.is_subscriber()));
revoke all on public.content from anon, authenticated;
grant select on public.content to authenticated;

-- Syncing progress is part of the paid plan. People can still read (and download) what they already saved.
drop policy if exists "own rows: add" on public.entries;
drop policy if exists "own rows: change" on public.entries;
create policy "own rows: add"    on public.entries for insert to authenticated with check ((select auth.uid()) = user_id and (select public.is_subscriber()));
create policy "own rows: change" on public.entries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id and (select public.is_subscriber()));
