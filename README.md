# DomesticPay

**From informal domestic work to verifiable on-chain credit history.**
DomesticPay is a Soroban smart contract on Stellar where an employer pays a domestic worker's salary in USDC and, in **one atomic transaction**, repays any open salary advance, routes a configurable percentage into the worker's emergency vault, and transfers the net pay. Every payment builds an on-chain history that powers a **portable credit passport** (`get_credit_profile`) and **interest-free, self-repaying salary advances**.

Built for **Stellar Hacks: Full Orbit** · Repository: https://github.com/Maurezg7/domesticpay

---

## The Problem

- According to the ILO (2025), **14.6 million people** work in paid domestic labor across Latin America and the Caribbean, **over 3 in 4 informally** (~89% women), and **~80 million globally** (83% informal).
- Paid in cash or ad-hoc transfers, workers lack any verifiable proof of income or job continuity.
- Without formal credit history, banks reject them, forcing reliance on predatory informal lenders or unrecorded employer IOUs during emergencies, with no dedicated savings buffer.

## How `deposit_salary` Works (Single Atomic Transaction)

When an employer calls `deposit_salary(employer, worker, amount)`:

1. **Punctuality check:** compares the current ledger against `last_deposit_ledger + period_ledgers + grace` (default 20% grace window) to record on-time payment consistency.
2. **Automatic advance repayment (net-off):** if an `Active` advance exists for `(employer, worker)`, `repaid = min(advance.outstanding, amount)` is deducted on-chain. Because the employer funded the advance directly on approval, `repaid` is settled by net-off without an extra token transfer. When `outstanding` reaches `0`, the advance becomes `Repaid` and emits `AdvanceRepaid`.
3. **Emergency fund split:** `emergency = (amount - repaid) * ratio_bps / 10_000` (integer floor, worker-configurable between 5% and 30%, default 10%) is transferred from the employer to the contract's `Vault(worker)`.
4. **Net payout:** `net = amount - repaid - emergency` (absorbing any rounding remainder) is transferred directly from the employer to the worker.
5. **Accounting & history:** updates per-pair `Employment`, multi-employer `WorkerStats`, FIFO recent salary window, and paginated `PaymentRecord` history, then emits `SalaryDeposited`.

**Accounting invariant:** `gross == repaid + emergency + net` on every payment, and the contract token balance always equals the sum of all worker emergency vaults (`contract_balance == Σ vault`). All amounts use integer math (`i128`, 7 decimals for USDC) and basis points (`10_000 = 100%`).

### Credit Passport & Self-Repaying Advances

- **Credit limit (`get_credit_limit`):** per employment pair, requires at least 2 deposits and scales from 25% to 50% of the recent 3-payment average (halved if punctuality drops below 80%), ensuring the next paycheck covers full repayment.
- **Portable passport (`get_credit_profile`):** aggregates all employers of a worker into a `0..=1000` score and tier (`NEW`, `A`, `B`, `C`, `D`) based on punctuality (40%), tenure (25%), advance repayment (25%), and emergency savings (10%), readable permissionlessly by any lender or Soroban contract.

## Current Status

- **Phase 1 — Core Smart Contract: Complete**
  - Full Soroban contract implemented in Rust (`soroban-sdk` 29): employment lifecycle (multi-employer), atomic `deposit_salary` split, pure credit limit and scoring model, advance request/approve/cancel/reject/repay lifecycle, emergency vault withdrawals, and admin configuration/upgrade.
  - **56/56 unit tests passing** (`cargo test`), covering table tests from the credit model, accounting invariants, ledger-based punctuality, auth enforcement, TTL extensions, and edge cases.
- **Pending (next phases):**
  - Stellar Testnet deployment, verified contract ID / transaction hashes, and TypeScript bindings generation.
  - Next.js web app (employer view with Stellar Wallets Kit, mobile-first worker view with OpenZeppelin Smart Account passkeys + relayer, and public `/passport/[address]` verifier view).

## Running Tests & Building Wasm

### Prerequisites

- [Rust](https://rustup.rs/) (stable) with the `wasm32v1-none` target:
  ```bash
  rustup target add wasm32v1-none
  ```
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (tested with `v30.0.1`) for building the `.wasm` artifact.

### Commands

```bash
# Run all 56 unit and integration tests
cargo test

# Lint and format checks (same checks as CI)
cargo fmt --all -- --check
cargo clippy --all-targets -- -D warnings

# Build the Soroban contract to Wasm
stellar contract build
# Output: target/wasm32v1-none/release/domesticpay.wasm
```

## Repository Structure

```text
domesticpay/
├── Cargo.toml                        # Cargo workspace (soroban-sdk 29, release profile)
├── .github/workflows/ci.yml          # CI: rustfmt, clippy, cargo test, stellar contract build
├── contracts/
│   └── domesticpay/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs                # #[contract] entrypoints & state transitions
│           ├── credit.rs             # Pure advance-limit & credit-score math + table tests
│           ├── types.rs              # Constants, storage keys, structs & enums
│           ├── errors.rs             # Typed #[contracterror] enum
│           ├── events.rs             # #[contractevent] definitions
│           ├── storage.rs            # Typed instance/persistent helpers & TTL extension
│           └── test/                 # Integration tests (admin, advance, credit, deposit, emergency, employment)
├── docs/context/                     # Product brief, architecture, contract spec, credit model & ADRs
├── AGENTS.md / CLAUDE.md             # Agent instructions & project invariants
├── TAREAS.md                         # Task checklist across phases
└── LICENSE                           # MIT License
```

## License

This project is licensed under the [MIT License](LICENSE) — Copyright (c) 2026 Maurezg7.
