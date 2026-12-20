-- Knight Challenge — migration 0002: Journal mode, rules checklist, richer trades
-- Run AFTER 0001, once. Purely additive: existing challenges and trades are untouched.

-- ───────────────────────── Extra trade columns (from the full Exness row) ─────────────────────────
alter table public.trades
  add column order_id     text check (char_length(order_id) <= 32),
  add column take_profit  numeric(18,5) check (take_profit > 0),
  add column stop_loss    numeric(18,5) check (stop_loss > 0),
  add column close_reason text check (char_length(close_reason) <= 40),
  add column fees         numeric(14,2) not null default 0;   -- commission / swap column

-- ───────────────────────── journals (normal broker accounts, no challenge rules) ─────────────────────────
create table public.journals (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 80),
  broker           text not null default 'Exness' check (char_length(broker) between 1 and 60),
  currency         text not null default 'USD' check (char_length(currency) between 2 and 6),
  starting_balance numeric(14,2) not null default 0 check (starting_balance >= 0),
  notes            text check (char_length(notes) <= 4000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index journals_user_idx on public.journals (user_id, created_at desc);
create trigger journals_updated_at before update on public.journals
  for each row execute function public.set_updated_at();

-- ───────────────────────── trades may now belong to a journal OR a challenge ─────────────────────────
alter table public.trades alter column challenge_id drop not null;
alter table public.trades add column journal_id uuid references public.journals (id) on delete cascade;
alter table public.trades add constraint trades_exactly_one_parent check (num_nonnulls(challenge_id, journal_id) = 1);
-- NULLs are distinct, so this never conflicts with challenge rows.
alter table public.trades add constraint trades_journal_dedupe_unique unique (journal_id, dedupe_key);
create index trades_journal_close_idx on public.trades (journal_id, close_time) where journal_id is not null;

create or replace function public.trades_check_owner()
returns trigger language plpgsql as $$
begin
  if new.challenge_id is not null and not exists
     (select 1 from public.challenges c where c.id = new.challenge_id and c.user_id = new.user_id) then
    raise exception 'trade user_id must match challenge owner';
  end if;
  if new.journal_id is not null and not exists
     (select 1 from public.journals j where j.id = new.journal_id and j.user_id = new.user_id) then
    raise exception 'trade user_id must match journal owner';
  end if;
  return new;
end $$;

drop trigger if exists trades_owner_check on public.trades;
create trigger trades_owner_check before insert or update of challenge_id, journal_id, user_id on public.trades
  for each row execute function public.trades_check_owner();

-- ───────────────────────── checklist_items (the user's trading rules) ─────────────────────────
create table public.checklist_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 500),
  position    integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index checklist_items_user_idx on public.checklist_items (user_id, position);
create trigger checklist_items_updated_at before update on public.checklist_items
  for each row execute function public.set_updated_at();

-- ───────────────────────── trade_checks (rule ticked / not ticked per trade) ─────────────────────────
-- rule_title is a snapshot: deleting or renaming a rule never rewrites your history.
create table public.trade_checks (
  id                uuid primary key default gen_random_uuid(),
  trade_id          uuid not null references public.trades (id) on delete cascade,
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  checklist_item_id uuid references public.checklist_items (id) on delete set null,
  rule_title        text not null check (char_length(rule_title) between 1 and 120),
  followed          boolean not null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (trade_id, checklist_item_id)
);
create index trade_checks_trade_idx on public.trade_checks (trade_id);
create index trade_checks_item_idx on public.trade_checks (checklist_item_id);
create trigger trade_checks_updated_at before update on public.trade_checks
  for each row execute function public.set_updated_at();

create or replace function public.trade_checks_check_owner()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.trades t where t.id = new.trade_id and t.user_id = new.user_id) then
    raise exception 'check user_id must match trade owner';
  end if;
  if new.checklist_item_id is not null and not exists
     (select 1 from public.checklist_items i where i.id = new.checklist_item_id and i.user_id = new.user_id) then
    raise exception 'check user_id must match rule owner';
  end if;
  return new;
end $$;
create trigger trade_checks_owner_check before insert or update of trade_id, checklist_item_id, user_id on public.trade_checks
  for each row execute function public.trade_checks_check_owner();

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.journals        enable row level security;
alter table public.checklist_items enable row level security;
alter table public.trade_checks    enable row level security;

create policy journals_select on public.journals for select to authenticated using (user_id = (select auth.uid()));
create policy journals_insert on public.journals for insert to authenticated with check (user_id = (select auth.uid()));
create policy journals_update on public.journals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy journals_delete on public.journals for delete to authenticated using (user_id = (select auth.uid()));

create policy items_select on public.checklist_items for select to authenticated using (user_id = (select auth.uid()));
create policy items_insert on public.checklist_items for insert to authenticated with check (user_id = (select auth.uid()));
create policy items_update on public.checklist_items for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy items_delete on public.checklist_items for delete to authenticated using (user_id = (select auth.uid()));

create policy checks_select on public.trade_checks for select to authenticated using (user_id = (select auth.uid()));
create policy checks_insert on public.trade_checks for insert to authenticated with check (user_id = (select auth.uid()));
create policy checks_update on public.trade_checks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy checks_delete on public.trade_checks for delete to authenticated using (user_id = (select auth.uid()));

-- Trades: challenge trades still need an ACTIVE challenge; journal trades just need to be yours.
drop policy trades_insert on public.trades;
drop policy trades_delete on public.trades;
create policy trades_insert on public.trades for insert to authenticated with check (
  user_id = (select auth.uid())
  and (
    (challenge_id is not null and exists (select 1 from public.challenges c where c.id = challenge_id and c.status = 'active'))
    or (journal_id is not null and exists (select 1 from public.journals j where j.id = journal_id))
  )
);
create policy trades_delete on public.trades for delete to authenticated using (
  user_id = (select auth.uid())
  and (
    (challenge_id is not null and exists (select 1 from public.challenges c where c.id = challenge_id and c.status = 'active'))
    or journal_id is not null
  )
);

-- ───────────────────────── Views ─────────────────────────
create view public.journal_overview with (security_invoker = true) as
select
  j.*,
  coalesce(t.trade_count, 0) as trade_count,
  coalesce(t.wins, 0)        as wins,
  coalesce(t.losses, 0)      as losses,
  coalesce(t.net_profit, 0)  as net_profit,
  j.starting_balance + coalesce(t.net_profit, 0) as balance
from public.journals j
left join (
  select journal_id,
         count(*)                           as trade_count,
         count(*) filter (where profit > 0) as wins,
         count(*) filter (where profit < 0) as losses,
         sum(profit)                        as net_profit
  from public.trades where journal_id is not null group by journal_id
) t on t.journal_id = j.id;

-- ───────────────────────── Grants ─────────────────────────
grant select, insert, update, delete on public.journals, public.checklist_items, public.trade_checks to authenticated;
grant select on public.journal_overview to authenticated;
