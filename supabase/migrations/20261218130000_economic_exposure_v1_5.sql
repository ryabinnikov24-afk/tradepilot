begin;

-- =====================================================
-- 1. ACCOUNT EQUITY
-- =====================================================

-- Realized balance remains separate from current equity.
-- Current equity includes unrealized P&L.
-- NULL means the current equity has not been supplied.

alter table public.accounts
add column current_equity numeric(14,2);

-- =====================================================
-- 2. ECONOMIC EXPOSURE EXTENSIONS
-- =====================================================

-- The liquidation threshold may be unknown.
alter table public.account_economic_exposure
alter column liquidation_balance drop not null;

alter table public.account_economic_exposure
add column payout_eligibility_balance numeric(14,2),
add column personal_capital_floor numeric(14,2),
add column drawdown_type text,
add column initial_drawdown_allowance numeric(14,2),
add column trailing_drawdown_amount numeric(14,2),
add column high_water_mark numeric(14,2),
add column drawdown_lock_trigger numeric(14,2),
add column locked_liquidation_balance numeric(14,2),
add column drawdown_threshold_locked boolean
  not null default false;

-- =====================================================
-- 3. ECONOMIC EXPOSURE CONSTRAINTS
-- =====================================================

alter table public.account_economic_exposure
add constraint drawdown_type_valid
check (
  drawdown_type is null
  or drawdown_type in ('intraday', 'end_of_day', 'static')
);

alter table public.account_economic_exposure
add constraint economic_exposure_amounts_nonnegative
check (
  (liquidation_balance is null or liquidation_balance >= 0)
  and (payout_eligibility_balance is null or payout_eligibility_balance >= 0)
  and (personal_capital_floor is null or personal_capital_floor >= 0)
  and (initial_drawdown_allowance is null or initial_drawdown_allowance >= 0)
  and (trailing_drawdown_amount is null or trailing_drawdown_amount >= 0)
  and (high_water_mark is null or high_water_mark >= 0)
  and (drawdown_lock_trigger is null or drawdown_lock_trigger >= 0)
  and (locked_liquidation_balance is null or locked_liquidation_balance >= 0)
);
alter table public.account_economic_exposure
add constraint drawdown_lock_consistent
check (
  (
        drawdown_threshold_locked = true
    and locked_liquidation_balance is not null
    and liquidation_balance is not null
    and liquidation_balance = locked_liquidation_balance
  )
  or
  (
    drawdown_threshold_locked = false
    and locked_liquidation_balance is null
  )
);

-- =====================================================
-- 4. ACCOUNT / INSTRUMENT OPERATING SETTINGS
-- =====================================================

create table public.account_instrument_operating_settings (
  id uuid primary key default gen_random_uuid(),

  account_id uuid not null
    references public.accounts(id) on delete cascade,

  instrument_id uuid not null
    references public.instruments(id) on delete restrict,

  initial_margin numeric(14,2),
  maintenance_margin numeric(14,2),
  intended_max_contracts integer,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint account_instrument_unique
    unique (account_id, instrument_id),

  constraint operating_margin_nonnegative
    check (
      (initial_margin is null or initial_margin >= 0)
      and
      (maintenance_margin is null or maintenance_margin >= 0)
    ),

  constraint intended_contracts_positive
    check (
      intended_max_contracts is null
      or intended_max_contracts > 0
    ),

  constraint maintenance_margin_not_above_initial
    check (
      initial_margin is null
      or maintenance_margin is null
      or maintenance_margin <= initial_margin
    )
);

create index account_instrument_settings_account_idx
on public.account_instrument_operating_settings(account_id);

create index account_instrument_settings_instrument_idx
on public.account_instrument_operating_settings(instrument_id);

-- =====================================================
-- 5. UPDATED_AT TRIGGER
-- =====================================================

create trigger account_instrument_operating_settings_updated_at
before update on public.account_instrument_operating_settings
for each row
execute function public.set_updated_at();

-- =====================================================
-- 6. ROW LEVEL SECURITY
-- =====================================================

alter table public.account_instrument_operating_settings
enable row level security;

create policy "Users manage their own instrument operating settings"
on public.account_instrument_operating_settings
for all
to authenticated
using (
  exists (
    select 1
    from public.accounts a
    where a.id = account_instrument_operating_settings.account_id
      and a.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.accounts a
    where a.id = account_instrument_operating_settings.account_id
      and a.user_id = (select auth.uid())
  )
);

-- =====================================================
-- 7. EXPLICIT TABLE PERMISSIONS
-- =====================================================

revoke all on table
  public.account_instrument_operating_settings
from anon, authenticated;

grant select, insert, update, delete on table
  public.account_instrument_operating_settings
to authenticated;

commit;