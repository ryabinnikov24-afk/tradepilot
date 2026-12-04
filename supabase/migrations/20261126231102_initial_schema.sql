-- TradePilot
-- Initial database schema
-- Economic Exposure v1.5
-- This migration has not yet been applied remotely.

begin;

-- =====================================================
-- 1. ACCOUNT TYPES
-- =====================================================

create type public.account_type as enum (
  'personal',
  'funded',
  'evaluation'
);

-- =====================================================
-- 2. ACCOUNTS
-- =====================================================

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  account_type public.account_type not null,
  provider text,
  currency text not null default 'USD',
  initial_balance numeric(14,2) not null default 0,
  current_balance numeric(14,2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint accounts_name_not_empty
    check (length(trim(name)) > 0),

  constraint accounts_currency_format
    check (currency ~ '^[A-Z]{3}$'),

  constraint accounts_initial_balance_nonnegative
    check (initial_balance >= 0)
);

create index accounts_user_id_idx
  on public.accounts(user_id);

-- =====================================================
-- 3. FUTURES INSTRUMENTS
-- =====================================================

create table public.instruments (
  id uuid primary key default gen_random_uuid(),
  symbol text not null unique,
  name text not null,
  exchange text not null,
  point_value numeric(12,4) not null,
  tick_size numeric(12,6) not null,
  tick_value numeric(12,4) not null,
  currency text not null default 'USD',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),

  constraint instruments_positive_specs
    check (
      point_value > 0
      and tick_size > 0
      and tick_value > 0
    ),

  constraint instruments_tick_value_consistent
    check (tick_value = point_value * tick_size)
);

insert into public.instruments
  (symbol, name, exchange, point_value, tick_size, tick_value)
values
  ('NQ', 'E-mini Nasdaq-100', 'CME', 20, 0.25, 5),
  ('MNQ', 'Micro E-mini Nasdaq-100', 'CME', 2, 0.25, 0.50),
  ('ES', 'E-mini S&P 500', 'CME', 50, 0.25, 12.50),
  ('MES', 'Micro E-mini S&P 500', 'CME', 5, 0.25, 1.25);

-- =====================================================
-- 4. COMMISSION PROFILES
-- Costs are account- and instrument-specific.
-- Values represent round-trip costs per contract.
-- =====================================================

create table public.commission_profiles (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  instrument_id uuid not null references public.instruments(id),
  commission_per_contract_round_trip numeric(12,4) not null default 0,
  other_fees_per_contract_round_trip numeric(12,4) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint commission_profile_unique
    unique (account_id, instrument_id),

  constraint commission_nonnegative
    check (
      commission_per_contract_round_trip >= 0
      and other_fees_per_contract_round_trip >= 0
    )
);

-- =====================================================
-- 5. INDEPENDENT ACCOUNT RISK SETTINGS
-- No shared risk pool between accounts.
-- =====================================================

create table public.account_risk_settings (
  account_id uuid primary key references public.accounts(id) on delete cascade,
  max_risk_per_trade numeric(14,2),
  daily_loss_limit numeric(14,2),
  max_total_open_risk numeric(14,2),
  max_contracts integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint risk_limits_nonnegative
    check (
      (max_risk_per_trade is null or max_risk_per_trade >= 0)
      and (daily_loss_limit is null or daily_loss_limit >= 0)
      and (max_total_open_risk is null or max_total_open_risk >= 0)
      and (max_contracts is null or max_contracts > 0)
    )
);

-- =====================================================
-- 6. ECONOMIC EXPOSURE CONFIGURATION
--
-- Payout threshold = initial_balance + payout_profit_target
--
-- Payout surplus = max(0, current_balance - threshold)
--
-- Payout recovery deficit = max(0, threshold - current_balance)
--
-- Capital buffer / liquidation headroom =
-- current_balance - liquidation_balance
--
-- Minimum viable risk and operational status are
-- calculated dynamically in the TypeScript engine.
-- =====================================================

create table public.account_economic_exposure (
  account_id uuid primary key references public.accounts(id) on delete cascade,

  -- Required for funded accounts.
  -- Represents profit required above initial balance.
  payout_profit_target numeric(14,2),

  -- Absolute account balance at the liquidation boundary.
  liquidation_balance numeric(14,2) not null,

  -- Evaluation fees paid and recovered.
  -- Unrecovered fees are calculated, not duplicated.
  evaluation_fees_paid numeric(14,2) not null default 0,
  evaluation_fees_recovered numeric(14,2) not null default 0,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint payout_target_positive
    check (
      payout_profit_target is null
      or payout_profit_target > 0
    ),

  constraint evaluation_fees_nonnegative
    check (
      evaluation_fees_paid >= 0
      and evaluation_fees_recovered >= 0
      and evaluation_fees_recovered <= evaluation_fees_paid
    )
);

-- =====================================================
-- 7. UPDATED_AT TRIGGER
-- =====================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create trigger accounts_updated_at
before update on public.accounts
for each row execute function public.set_updated_at();

create trigger commission_profiles_updated_at
before update on public.commission_profiles
for each row execute function public.set_updated_at();

create trigger account_risk_settings_updated_at
before update on public.account_risk_settings
for each row execute function public.set_updated_at();

create trigger account_economic_exposure_updated_at
before update on public.account_economic_exposure
for each row execute function public.set_updated_at();

-- =====================================================
-- 8. ROW LEVEL SECURITY
-- =====================================================

alter table public.accounts enable row level security;
alter table public.instruments enable row level security;
alter table public.commission_profiles enable row level security;
alter table public.account_risk_settings enable row level security;
alter table public.account_economic_exposure enable row level security;

-- Accounts: users can access only their own accounts.

create policy "Users manage their own accounts"
on public.accounts
for all
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

-- Instruments: read-only for authenticated users.

create policy "Authenticated users can read instruments"
on public.instruments
for select
to authenticated
using (true);

-- Commission profiles: ownership inherited from account.

create policy "Users manage their own commission profiles"
on public.commission_profiles
for all
to authenticated
using (
  exists (
    select 1
    from public.accounts a
    where a.id = commission_profiles.account_id
      and a.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.accounts a
    where a.id = commission_profiles.account_id
      and a.user_id = (select auth.uid())
  )
);

-- Risk settings: ownership inherited from account.

create policy "Users manage their own risk settings"
on public.account_risk_settings
for all
to authenticated
using (
  exists (
    select 1
    from public.accounts a
    where a.id = account_risk_settings.account_id
      and a.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.accounts a
    where a.id = account_risk_settings.account_id
      and a.user_id = (select auth.uid())
  )
);

-- Economic exposure: ownership inherited from account.

create policy "Users manage their own economic exposure"
on public.account_economic_exposure
for all
to authenticated
using (
  exists (
    select 1
    from public.accounts a
    where a.id = account_economic_exposure.account_id
      and a.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.accounts a
    where a.id = account_economic_exposure.account_id
      and a.user_id = (select auth.uid())
  )
);

-- =====================================================
-- 9. EXPLICIT TABLE PERMISSIONS
-- =====================================================

revoke all on table
  public.accounts,
  public.instruments,
  public.commission_profiles,
  public.account_risk_settings,
  public.account_economic_exposure
from anon, authenticated;

grant select, insert, update, delete on table
  public.accounts,
  public.commission_profiles,
  public.account_risk_settings,
  public.account_economic_exposure
to authenticated;

grant select on table public.instruments to authenticated;

commit;
