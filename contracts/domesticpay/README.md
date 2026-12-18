# DomesticPay contract

This is the Soroban contract behind DomesticPay, written in Rust with `soroban-sdk` 29. It handles employment relationships, atomic salary payments, self-repaying advances, the workers' emergency vaults and the credit passport.

- **Testnet ID:** [`CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY`](https://stellar.expert/explorer/testnet/contract/CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY)
- **Token:** Circle testnet USDC SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`. It is set once in the constructor and never accepted as a parameter.
- **Normative spec:** [`docs/context/03-contract-spec.md`](../../docs/context/03-contract-spec.md)
- **Credit model:** [`docs/context/04-credit-model.md`](../../docs/context/04-credit-model.md)

## Units

- **Amounts** are `i128` with 7 decimals: `1 USDC = 10_000_000`.
- **Percentages** are basis points: `10_000 = 100%`.
- **Time** is measured in ledgers, about 5 s each. One day is `17_280` ledgers.

## Public interface

### Employment (consent first)

| Function | Auth | What it does |
|---|---|---|
| `register_employment(employer, worker, salary, period_ledgers)` | employer | Creates an **offer**. It is not payable yet. A worker can have at most 10 pending offers. |
| `accept_employment(worker, employer)` | worker | Accepts the offer. The relationship becomes payable and counts toward her passport. |
| `decline_employment(worker, employer)` | worker | Declines an offer. |
| `end_employment(employer, worker)` | employer | Ends the relationship. Refused while an advance is still outstanding. |
| `get_employment(employer, worker)` · `get_employers(worker)` · `get_pending_employers(worker)` | none | Reads. |

### Salary

| Function | Auth | What it does |
|---|---|---|
| `deposit_salary(employer, worker, amount) -> PaymentRecord` | employer | In one invocation: repays the open advance by net-off, transfers `emergency` to the contract vault and `net` to the worker, updates history and stats, and emits `SalaryDeposited`. |
| `get_history(worker, start, limit)` · `get_payment_count(worker)` | none | Paginated payment records, at most 50 per page. |

The steps inside `deposit_salary`:

1. `repaid = min(advance.outstanding, amount)`. The employer already paid the advance out on approval, so this needs no token transfer.
2. `emergency = (amount - repaid) * ratio_bps / 10_000`, rounded down.
3. `net = amount - repaid - emergency`, so the net absorbs any rounding remainder.
4. **Counting and punctuality:** the payment is **counted** if it falls in a new period (`now + grace >= last_counted + period`). It is **on time** if `now <= last_counted + period + grace`, where grace is 20% of the period by default. An extra payment inside the same period still moves money but adds no history.

**Invariant:** `gross == repaid + emergency + net`. The contract's token balance equals the sum of all vaults.

### Advances

| Function | Auth | What it does |
|---|---|---|
| `get_credit_limit(worker, employer) -> i128` | none | Limit for this employment: 25%, 40% or 50% of the last 3 salaries' average, depending on how many payments are counted (2, 3–5 or 6+). Halved below 80% punctuality, minus any outstanding advance. |
| `request_advance(worker, employer, amount) -> Advance` | worker | Opens a `Requested` advance within the limit. Only one open advance per pair. |
| `cancel_advance(worker, employer)` | worker | Cancels her pending request. |
| `approve_advance(employer, worker) -> Advance` | employer | Transfers the amount employer → worker and sets the advance to `Active`. |
| `reject_advance(employer, worker)` | employer | Rejects a pending request. |
| `get_advance(employer, worker)` | none | Reads. |

An advance is repaid only through `deposit_salary`. When `outstanding` reaches 0 it becomes `Repaid` and `AdvanceRepaid` is emitted.

### Emergency fund

| Function | Auth | What it does |
|---|---|---|
| `set_emergency_fund_ratio(worker, ratio_bps)` | worker | Sets her savings share, between 5% and 30%. The default is 10%. |
| `withdraw_emergency(worker, amount) -> i128` | worker | Pays out from her vault and returns the remaining balance. |
| `get_ratio(worker)` · `get_vault_balance(worker)` | none | Reads. |

### Credit passport

`get_credit_profile(worker) -> CreditProfile` aggregates every employer of the worker. Anyone can read it, with no permission needed.

| Pillar | Weight | Component |
|---|---|---|
| Punctuality | 40% | `on_time / counted` |
| Tenure | 25% | ledgers since the first counted payment, full at 180 days |
| Repayment | 25% | `repaid / taken`, or 60% when she has never taken an advance |
| Savings | 10% | `vault / average salary`, capped at 100% |

- **Score:** `0..=1000`.
- **Tier:** `A` ≥ 800, `B` ≥ 650, `C` ≥ 500, `D` otherwise, or `NEW` below 2 counted payments.
- **Fields returned:** every component, plus `version` (the score model, currently `2`), `issued_at_ledger` and `issued_at_timestamp`.

### Admin

| Function | Auth | What it does |
|---|---|---|
| `__constructor(admin, token)` | none | Runs at deploy. Fixes the admin and the token. |
| `get_config()` · `token()` | none | Reads. |
| `set_config(config)` | admin | Sets `min_ratio_bps`, `max_ratio_bps`, `default_ratio_bps`, `grace_bps` and `min_period_ledgers`. Testnet uses `min_period_ledgers = 120`, about 10 minutes. |
| `upgrade(new_wasm_hash)` | admin | Upgrades the Wasm. Kept for testnet iteration (ADR-018). |

## Events

| Event | Emitted when |
|---|---|
| `EmploymentRegistered` | An offer is created |
| `EmploymentAccepted` | The worker accepts an offer |
| `EmploymentDeclined` | The worker declines an offer |
| `SalaryDeposited` | A salary is paid. Topics: `worker`, `employer`. Data: `gross`, `repaid`, `emergency`, `net`, `on_time`, `counted`, `index` |
| `AdvanceRequested` | The worker requests an advance |
| `AdvanceApproved` | The employer approves an advance |
| `AdvanceRepaid` | An advance's `outstanding` reaches 0 |
| `RatioUpdated` | The worker changes her savings share |
| `EmergencyWithdrawn` | The worker withdraws from her vault |

## Errors

| # | Error | # | Error |
|---|---|---|---|
| 1 | `InvalidAmount` | 9 | `NoPendingAdvance` |
| 2 | `InvalidPeriod` | 10 | `ExceedsCreditLimit` |
| 3 | `SameAddress` | 11 | `InsufficientHistory` |
| 4 | `EmploymentExists` | 12 | `InsufficientVault` |
| 5 | `EmploymentNotFound` | 13 | `InvalidConfig` |
| 6 | `EmploymentInactive` | 14 | `EmploymentNotAccepted` |
| 7 | `RatioOutOfBounds` | 15 | `TooManyPendingOffers` |
| 8 | `AdvanceAlreadyOpen` | 16 | `NoPendingOffer` |

## Source layout

| File | Contents |
|---|---|
| `src/lib.rs` | `#[contract]` entrypoints and state transitions |
| `src/credit.rs` | Pure limit and score functions, with no storage access and with table tests |
| `src/types.rs` | Constants, `DataKey`, `Employment`, `Advance`, `PaymentRecord`, `CreditProfile`, `Config` |
| `src/storage.rs` | Typed get/set helpers. Persistent entries are extended on every write, and the instance TTL on every public call (ADR-013). |
| `src/events.rs` | `#[contractevent]` definitions |
| `src/errors.rs` | `#[contracterror]` codes |
| `src/test/` | Integration tests against a test USDC SAC: admin, advance, constructor, credit, deposit, emergency, employment |

## Test and build

```bash
cargo test                                   # 65 tests
cargo clippy --all-targets -- -D warnings
stellar contract build                       # -> target/wasm32v1-none/release/domesticpay.wasm
```

The tests cover:
- The accounting invariant on every payment.
- Rounding.
- Ledger-based punctuality and grace.
- One counted payment per period.
- Worker consent.
- Credit limit tables.
- Score tables and tiers.
- Auth on every mutating function.
- The advance lifecycle and repayment across salaries.
- Vault withdrawals.
- TTL extension.
