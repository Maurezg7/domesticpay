# DomesticPay

**From informal domestic work to verifiable on-chain credit history.**
DomesticPay is a Soroban smart contract on Stellar where an employer pays a domestic worker's salary in USDC and, in **one atomic transaction**, repays any open salary advance, routes a configurable percentage into the worker's emergency vault, and transfers the net pay. Every payment builds an on-chain history that powers a **portable credit passport** (`get_credit_profile`) and **interest-free, self-repaying salary advances**.

Built for **Stellar Hacks: Full Orbit** · Repository: https://github.com/Maurezg7/domesticpay

**Live app (Stellar testnet):** https://domesticpay.vercel.app — employer dashboard at [`/employer`](https://domesticpay.vercel.app/employer) and worker app at [`/worker`](https://domesticpay.vercel.app/worker) (sign in with [Freighter](https://www.freighter.app/) on testnet). For a public credit passport read live from the contract, see [`/passport/GBVAZJ…CJUU`](https://domesticpay.vercel.app/passport/GBVAZJ6XD2UFN2ZAKHG6NCD5PDEPGKDM7WE4K33GA7NWI5SAE75YCJUU).

---

## The Problem

- According to the ILO (2025), **14.6 million people** work in paid domestic labor across Latin America and the Caribbean, **over 3 in 4 informally** (~89% women), and **~80 million globally** (83% informal).
- Paid in cash or ad-hoc transfers, workers lack any verifiable proof of income or job continuity.
- Without formal credit history, banks reject them, forcing reliance on predatory informal lenders or unrecorded employer IOUs during emergencies, with no dedicated savings buffer.

## How `deposit_salary` Works (Single Atomic Transaction)

When an employer calls `deposit_salary(employer, worker, amount)` (only after the worker accepted the relationship):

1. **Punctuality check:** compares the current ledger against `last_deposit_ledger + period_ledgers + grace` (default 20% grace window) to record on-time payment consistency.
2. **Automatic advance repayment (net-off):** if an `Active` advance exists for `(employer, worker)`, `repaid = min(advance.outstanding, amount)` is deducted on-chain. Because the employer funded the advance directly on approval, `repaid` is settled by net-off without an extra token transfer. When `outstanding` reaches `0`, the advance becomes `Repaid` and emits `AdvanceRepaid`.
3. **Emergency fund split:** `emergency = (amount - repaid) * ratio_bps / 10_000` (integer floor, worker-configurable between 5% and 30%, default 10%) is transferred from the employer to the contract's `Vault(worker)`.
4. **Net payout:** `net = amount - repaid - emergency` (absorbing any rounding remainder) is transferred directly from the employer to the worker.
5. **Accounting & history:** updates per-pair `Employment`, multi-employer `WorkerStats`, FIFO recent salary window, and paginated `PaymentRecord` history, then emits `SalaryDeposited`. Only **one payment per pay period is scored** (`counted`): extra payments in the same period still move money but add no credit history.

**Accounting invariant:** `gross == repaid + emergency + net` on every payment, and the contract token balance always equals the sum of all worker emergency vaults (`contract_balance == Σ vault`). All amounts use integer math (`i128`, 7 decimals for USDC) and basis points (`10_000 = 100%`).

### Credit Passport & Self-Repaying Advances

- **Credit limit (`get_credit_limit`):** per employment pair, requires at least 2 deposits and scales from 25% to 50% of the recent 3-payment average (halved if punctuality drops below 80%), ensuring the next paycheck covers full repayment.
- **Portable passport (`get_credit_profile`):** aggregates all employers of a worker into a `0..=1000` score and tier (`NEW`, `A`, `B`, `C`, `D`) based on punctuality (40%), tenure (25%, measured in time since the first scored payment, full at 180 days), advance repayment (25%), and emergency savings (10%), readable permissionlessly by any lender or Soroban contract.

### Consent and anti-gaming

- **The worker must accept every employer.** `register_employment` only creates an offer (`get_pending_employers`); `accept_employment` (signed by the worker) makes it payable and lets it count toward her passport. A stranger cannot pay her dust late to lower her punctuality, nor grow the list the passport iterates. Pending offers are capped at 10 and can be declined.
- **The score cannot be inflated by paying fast.** One scored payment per period, a minimum pay period (`Config.min_period_ledgers`, 1 day by default) and time-based tenure mean history only grows with real time. On the testnet demo the admin lowered the minimum period to 120 ledgers (~10 min) so judges can try several periods in minutes; read it with `get_config`.

## Current Status

- **Phase 1 — Core Smart Contract: Complete**
  - Full Soroban contract implemented in Rust (`soroban-sdk` 29): employment lifecycle (multi-employer), atomic `deposit_salary` split, pure credit limit and scoring model, advance request/approve/cancel/reject/repay lifecycle, emergency vault withdrawals, and admin configuration/upgrade.
  - **65/65 unit tests passing** (`cargo test`), covering table tests from the credit model, accounting invariants, ledger-based punctuality, worker consent, one-scored-payment-per-period, auth enforcement, TTL extensions, and edge cases.
- **Phase 2 — Testnet deployment: Live**
  - Contract ID: [`CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY`](https://stellar.expert/explorer/testnet/contract/CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY) (token: Circle testnet USDC SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`). Full details in [`deployments/testnet.json`](deployments/testnet.json).
  - Verifiable end-to-end run (`./scripts/smoke-test.sh`): [`register_employment`](https://stellar.expert/explorer/testnet/tx/bbb6c46a7bf23f638714ed76f69d3023c54a0ffcf935f04273db405569a253e1) and an atomic [`deposit_salary`](https://stellar.expert/explorer/testnet/tx/df135b23b62f3e2b4bba46070b84760b2897c6263398055d50f1998a3ebbdb44) of 100 USDC → 10 USDC to the emergency vault + 90 USDC net to the worker in one transaction.
  - `./scripts/e2e-advance.sh` checks on-chain: a 20 USDC advance within the credit limit is approved, then repaid automatically by the next 100 USDC salary (20 repaid + 16 emergency at 20% + 64 net), followed by an emergency withdrawal. The worker's passport moves from `NEW` to tier `B`.
- **Pending (next phases):**
  - Next.js web app (employer view with Stellar Wallets Kit, mobile-first worker view with OpenZeppelin Smart Account passkeys + relayer, and public `/passport/[address]` verifier view).

## Running Tests & Building Wasm

### Prerequisites

- [Rust](https://rustup.rs/) (stable) with the `wasm32v1-none` target:
  ```bash
  rustup target add wasm32v1-none
  ```
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (tested with `v30.1.0`) for building the `.wasm` artifact.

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

# Deploy to testnet, regenerate TS bindings and run an on-chain smoke test
./scripts/deploy.sh          # creates/funds the "admin" identity if missing
./scripts/bindings.sh        # -> web/packages/domesticpay
./scripts/smoke-test.sh      # register_employment + deposit_salary with testnet USDC
./scripts/e2e-advance.sh     # advance request/approve, auto-repayment on next salary, ratio change, emergency withdrawal
```

> Testnet USDC: the Circle faucet no longer lists Stellar, so the scripts buy Circle testnet USDC with Friendbot XLM on the testnet DEX (`stellar tx new path-payment-strict-receive`).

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
