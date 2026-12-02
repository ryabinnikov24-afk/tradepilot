# TradePilot — Milestone 2 Database Acceptance Record

**Date:** 2026-12-02  
**Status:** PASS — all five database acceptance tests completed

## Scope

This record documents behavioral acceptance testing of the TradePilot database foundation in the Supabase `tradepilot-dev` project.

The initial database migration, `20261126231102_initial_schema.sql`, was applied successfully. The five public tables in scope are:

- `accounts`
- `instruments`
- `commission_profiles`
- `account_risk_settings`
- `account_economic_exposure`

The four seeded futures instruments were verified:

| Symbol | Point value | Tick value |
|---|---:|---:|
| ES | $50.00 | $12.50 |
| MES | $5.00 | $1.25 |
| MNQ | $2.00 | $0.50 |
| NQ | $20.00 | $5.00 |

## Acceptance test results

| # | Test | Result | Evidence |
|---:|---|---|---|
| 1 | Account creation and retrieval | PASS | Created Personal, Funded, and Evaluation test accounts; account retrieval and subsequent joins confirmed the records. |
| 2 | Independent risk settings | PASS | Personal and Funded accounts retained distinct per-account risk settings. |
| 3 | Account-specific commissions | PASS | Separate NQ commission profiles were stored and joined to the correct accounts. |
| 4 | Economic exposure records | PASS | One exposure record was stored for each of the three account types; constraints were respected. |
| 5 | Two-user RLS isolation | PASS | Second authenticated-user simulation could not read the first user's account-related rows, while shared instruments remained readable. |

### Test data used

These are acceptance-test records, not production data or product defaults.

| Account type | Test account ID | Payout target | Liquidation balance | Evaluation fees paid | Fees recovered |
|---|---|---:|---:|---:|---:|
| Personal | `3d4f807a-22ae-41a1-8f06-3c6f2cade7f7` | $2,500 | $0 | $0 | $0 |
| Funded | `4651a07d-8378-4f1e-9d6c-ffc4c158e370` | $3,000 | $48,000 | $0 | $0 |
| Evaluation | `1023e6cb-608d-4fdc-bf93-f89647d8745e` | Not configured (`NULL`) | $0 | $300 | $100 |

The Evaluation account therefore had $200 in unrecovered evaluation fees at the time of the test.

### Commission profile values verified

| Account | Instrument | Commission per contract, round trip | Other fees per contract, round trip | Total |
|---|---|---:|---:|---:|
| Personal | NQ | $4.50 | $1.25 | $5.75 |
| Funded | NQ | $3.00 | $0.75 | $3.75 |

### Risk settings verified

| Account | Max risk per trade | Daily loss limit | Max total open risk | Max contracts |
|---|---:|---:|---:|---:|
| Personal | $250 | $1,000 | $1,500 | 5 |
| Funded | $100 | $500 | $750 | 3 |

## RLS verification details

Two Supabase Auth test identities were used:

- First test user (owner of the three test accounts): `8a8724f2-ec75-4a76-b9e9-675837ca47f9`
- Second test user (used for isolation checks): `322543d7-fd8a-4a75-8166-d190804c9a12`

In Supabase SQL Editor, the authenticated role and JWT subject were simulated within transactions using `SET LOCAL ROLE authenticated` and `SET LOCAL request.jwt.claim.sub = '<test-user-uuid>'`.

As the second test user, the following account-related tables returned no rows:

- `accounts`
- `account_risk_settings`
- `commission_profiles`
- `account_economic_exposure`

The same user could read the four shared instrument records (`ES`, `MES`, `MNQ`, `NQ`), as intended.

## Qualification / remaining verification

These tests verify database behavior under a simulated authenticated role and JWT subject in Supabase SQL Editor. They do **not** yet verify the complete authentication and authorization flow through the Next.js application.

Application-level authenticated account retrieval and creation through Supabase remains the next integration task.

## Completion decision

**Milestone 2 database acceptance tests: PASS.**

The database foundation is ready to proceed to the first application-level integration, subject to the qualification above.
