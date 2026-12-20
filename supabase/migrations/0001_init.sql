-- Knight Challenge — initial schema
-- Run in Supabase: SQL Editor → paste → Run. Safe to run once on an empty project.

create extension if not exists pgcrypto;

-- ───────────────────────── Enums ─────────────────────────
create type public.challenge_phase  as enum ('evaluation', 'funded');
create type public.challenge_status as enum ('active', 'passed', 'failed');
create type public.trade_side       as enum ('buy', 'sell');
create type public.trade_source     as enum ('paste', 'manual');

-- ───────────────────────── Helpers ─────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  broker       text not null default 'Exness',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── account_plans (reference data) ─────────────────────────
-- Default rules per account size and phase. Challenges copy these as a snapshot,
-- so later edits to a plan never change a running or finished challenge.
create table public.account_plans (
  id                  smallint generated always as identity primary key,
  account_size        numeric(14,2) not null check (account_size > 0),
  phase               public.challenge_phase not null,
  profit_target_pct   numeric(5,2)  check (profit_target_pct > 0 and profit_target_pct <= 100),
  max_daily_loss_pct  numeric(5,2)  not null check (max_daily_loss_pct > 0 and max_daily_loss_pct <= 100),
  max_total_loss_pct  numeric(5,2)  not null check (max_total_loss_pct > 0 and max_total_loss_pct <= 100),
  trailing_loss       boolean       not null default false,
  leverage            integer       not null default 50 check (leverage between 1 and 3000),
  payout_split_pct    numeric(5,2)  check (payout_split_pct between 0 and 100),
  unique (account_size, phase),
  check (phase = 'evaluation' or profit_target_pct is null),
  check (phase = 'funded' or profit_target_pct is not null),
  check (max_daily_loss_pct <= max_total_loss_pct)
);

insert into public.account_plans
  (account_size, phase, profit_target_pct, max_daily_loss_pct, max_total_loss_pct, trailing_loss, leverage, payout_split_pct)
select s, 'evaluation'::public.challenge_phase, 6, 3, 5, false, 50, null from unnest(array[5000, 10000, 25000, 50000, 100000]) s
union all
select s, 'funded'::public.challenge_phase, null, 3, 5, true, 50, 80 from unnest(array[5000, 10000, 25000, 50000, 100000]) s;

-- ───────────────────────── challenges ─────────────────────────
create table public.challenges (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_challenge_id   uuid references public.challenges (id) on delete set null,
  name                  text not null check (char_length(name) between 1 and 80),
  phase                 public.challenge_phase not null default 'evaluation',
  account_size          numeric(14,2) not null check (account_size > 0),
  -- rule snapshot (copied from account_plans, editable per challenge)
  profit_target_pct     numeric(5,2) check (profit_target_pct > 0 and profit_target_pct <= 100),
  max_daily_loss_pct    numeric(5,2) not null check (max_daily_loss_pct > 0 and max_daily_loss_pct <= 100),
  max_total_loss_pct    numeric(5,2) not null check (max_total_loss_pct > 0 and max_total_loss_pct <= 100),
  trailing_loss         boolean not null default false,
  leverage              integer not null default 50 check (leverage between 1 and 3000),
  payout_split_pct      numeric(5,2) check (payout_split_pct between 0 and 100),
  -- outcome (written by the app each time trades change)
  status                public.challenge_status not null default 'active',
  result_reason         text,
  final_balance         numeric(14,2),
  ended_at              timestamptz,
  started_at            timestamptz not null default now(),
  notes                 text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (phase = 'evaluation' or profit_target_pct is null),
  check (phase = 'funded' or profit_target_pct is not null),
  check (max_daily_loss_pct <= max_total_loss_pct),
  check ((status = 'active') = (ended_at is null)),
  check (status <> 'failed' or result_reason is not null)
);
create index challenges_user_status_idx on public.challenges (user_id, status, created_at desc);
create index challenges_parent_idx on public.challenges (parent_challenge_id);
create trigger challenges_updated_at before update on public.challenges
  for each row execute function public.set_updated_at();

-- ───────────────────────── trades ─────────────────────────
-- Times are stored exactly as shown in the broker terminal (wall-clock, tagged UTC),
-- so "which day" always matches what you see in Exness.
create table public.trades (
  id            uuid primary key default gen_random_uuid(),
  challenge_id  uuid not null references public.challenges (id) on delete cascade,
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  symbol        text not null check (char_length(symbol) between 1 and 32),
  side          public.trade_side not null,
  lots          numeric(10,2) not null check (lots > 0),
  open_price    numeric(18,5) not null check (open_price > 0),
  close_price   numeric(18,5) not null check (close_price > 0),
  open_time     timestamptz not null,
  close_time    timestamptz not null,
  profit        numeric(14,2) not null,
  notes         text check (char_length(notes) <= 2000),
  tags          text[] not null default '{}' check (cardinality(tags) <= 10),
  source        public.trade_source not null default 'paste',
  raw_text      text,
  dedupe_key    text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (close_time >= open_time),
  unique (challenge_id, dedupe_key)
);
create index trades_challenge_close_idx on public.trades (challenge_id, close_time);
create index trades_user_idx on public.trades (user_id);
create trigger trades_updated_at before update on public.trades
  for each row execute function public.set_updated_at();

-- A trade's owner must match its challenge's owner.
create or replace function public.trades_check_owner()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.challenges c where c.id = new.challenge_id and c.user_id = new.user_id) then
    raise exception 'trade user_id must match challenge owner';
  end if;
  return new;
end $$;
create trigger trades_owner_check before insert or update of challenge_id, user_id on public.trades
  for each row execute function public.trades_check_owner();

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.profiles       enable row level security;
alter table public.account_plans  enable row level security;
alter table public.challenges     enable row level security;
alter table public.trades         enable row level security;

create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy plans_read on public.account_plans for select to authenticated using (true);

create policy challenges_select on public.challenges for select to authenticated using (user_id = (select auth.uid()));
create policy challenges_insert on public.challenges for insert to authenticated with check (user_id = (select auth.uid()));
create policy challenges_update on public.challenges for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy challenges_delete on public.challenges for delete to authenticated using (user_id = (select auth.uid()));

create policy trades_select on public.trades for select to authenticated using (user_id = (select auth.uid()));
-- Trades can only be added to / removed from a challenge that is still active.
create policy trades_insert on public.trades for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.challenges c where c.id = challenge_id and c.status = 'active')
);
create policy trades_update on public.trades for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy trades_delete on public.trades for delete to authenticated using (
  user_id = (select auth.uid())
  and exists (select 1 from public.challenges c where c.id = challenge_id and c.status = 'active')
);

-- ───────────────────────── Views (respect RLS of the caller) ─────────────────────────
create view public.challenge_overview with (security_invoker = true) as
select
  c.*,
  coalesce(t.trade_count, 0)  as trade_count,
  coalesce(t.wins, 0)         as wins,
  coalesce(t.losses, 0)       as losses,
  coalesce(t.net_profit, 0)   as net_profit
from public.challenges c
left join (
  select challenge_id,
         count(*)                        as trade_count,
         count(*) filter (where profit > 0) as wins,
         count(*) filter (where profit < 0) as losses,
         sum(profit)                     as net_profit
  from public.trades group by challenge_id
) t on t.challenge_id = c.id;

create view public.user_challenge_stats with (security_invoker = true) as
select
  user_id,
  count(*)                                         as total,
  count(*) filter (where status = 'passed')        as passed,
  count(*) filter (where status = 'failed')        as failed,
  count(*) filter (where status = 'active')        as active,
  case when count(*) filter (where status in ('passed','failed')) = 0 then null
       else round(100.0 * count(*) filter (where status = 'passed')
            / count(*) filter (where status in ('passed','failed')), 1) end as pass_rate_pct
from public.challenges
group by user_id;

-- ───────────────────────── Grants ─────────────────────────
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.challenges, public.trades to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.account_plans, public.challenge_overview, public.user_challenge_stats to authenticated;
