# DomesticPay

**From informal work to verifiable credit history.**

DomesticPay is payroll for domestic workers on Stellar. The employer pays the salary in USDC. In **one atomic Soroban transaction**, the contract repays any open salary advance, moves a share of the salary into the worker's emergency fund and sends her the rest. Each payment adds to an on-chain record. That record becomes a **public credit passport** and unlocks **interest-free salary advances that repay themselves** on the next payday.

Built for **Stellar Hacks: Full Orbit** (DoraHacks).

| | |
|---|---|
| **Live app (testnet)** | https://domesticpay.vercel.app |
| **Demo video (2:15)** | https://youtu.be/5Ceozet2NY0 |
| **Contract (testnet)** | [`CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY`](https://stellar.expert/explorer/testnet/contract/CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY) |
| **Example passport** | [`/passport/GBVAZJ…CJUU`](https://domesticpay.vercel.app/passport/GBVAZJ6XD2UFN2ZAKHG6NCD5PDEPGKDM7WE4K33GA7NWI5SAE75YCJUU), read live from the contract |
| **Token** | Circle testnet USDC (SAC [`CBIELTK6…DAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)) |
| **Tests** | 65 contract tests (`cargo test`); CI runs rustfmt, clippy `-D warnings`, the tests and the Wasm build |

![DomesticPay landing page](docs/media/landing.webp)

---

## The problem

- **14.6 million people** do paid domestic work in Latin America and the Caribbean, and **more than 3 in 4 of them work informally**. About 89% are women. Worldwide the figure is about 80 million, 83% of them informal. *(ILO, The situation of domestic work in 2025.)*
- They are paid in cash, with no payslip. They have no proof of income or of how long they have held a job, so banks turn them away.
- When an emergency hits, the options are an informal lender at abusive rates or an unwritten IOU with the employer. There is rarely any savings to fall back on.

## The solution

| For the employer | For the worker | For a lender |
|---|---|---|
| Pays the salary from one screen. Sees the exact split, **simulated by the contract**, before signing. | Gets paid in USDC, builds savings automatically (5–30% of each salary, her choice) and can withdraw them at any time. | Reads a **0–1000 score and tier** from `get_credit_profile`. No API key, no permission and no paperwork needed. |
| Approves advances with one signature. They come back automatically from the next salary. | Requests an **interest-free advance** whenever her on-chain history makes her eligible. | Can verify each payment behind the score on stellar.expert. |

### One payment, three destinations, one transaction

```mermaid
sequenceDiagram
    participant E as Employer (Freighter)
    participant C as DomesticPay contract
    participant T as USDC (SAC)
    participant W as Worker
    E->>C: deposit_salary(employer, worker, 100 USDC)
    Note over C: 1. Repay open advance by net-off: 20 USDC<br/>(no transfer, the employer already paid it)
    C->>T: 2. transfer 16 USDC employer → contract vault (20% of the rest)
    C->>T: 3. transfer 64 USDC employer → worker
    Note over C: 4. Update history, score and limit<br/>Emit SalaryDeposited
    Note over E,W: If any step fails, the whole transaction reverts
```

These numbers come from [a real payment on testnet](https://stellar.expert/explorer/testnet/tx/e2a0b69b327871f2ddf6d408fb3b306a5336e1ae81b26b4896ffe7f473b64bb5): **100 = 20 repaid + 16 emergency fund + 64 net**, on time and counted.

**Invariants, enforced in code and covered by tests:**
- `gross == repaid + emergency + net` on every payment.
- The contract's token balance always equals the sum of all worker emergency vaults. The contract holds only the emergency funds, nothing else.
- Integer math only: `i128` amounts with 7 decimals, percentages in basis points (`10_000 = 100%`). The emergency share rounds down and the net absorbs the remainder.

---

## Try it (about 5 minutes)

The employer needs the [Freighter](https://www.freighter.app/) browser extension set to **Testnet**. The worker can use Freighter too, or just a **passkey** (fingerprint, face or screen lock).

1. **See a real passport.** No wallet needed: [open this passport](https://domesticpay.vercel.app/passport/GBVAZJ6XD2UFN2ZAKHG6NCD5PDEPGKDM7WE4K33GA7NWI5SAE75YCJUU). Every number on it is read from `get_credit_profile`.
2. **Prepare the employer's testnet account.** Fund it with Friendbot (`https://friendbot.stellar.org/?addr=<G…>`) and add a **USDC trustline** (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`). Then swap XLM for USDC on the testnet DEX, for example in [Stellar Lab](https://lab.stellar.org). The scripts below do it with `path-payment-strict-receive`. A worker who signs with Freighter needs the same Friendbot funding and trustline. A passkey worker needs neither.
3. **Worker:** open [`/worker`](https://domesticpay.vercel.app/worker) and tap **Create my account**. Your device creates a passkey and the app deploys your smart account (`C…`) in about 15 seconds. Copy your *pay code*.
4. **Employer:** open [`/employer`](https://domesticpay.vercel.app/employer), connect, paste the pay code and set a salary and period.
5. **Worker:** accept the offer. Nobody can pay you, or affect your history, without your consent.
6. **Employer:** pay the salary. Check the split preview first, then compare it with the transaction on stellar.expert.
7. After 2 counted payments the worker can **request an advance**. The employer approves it, and the next salary repays it automatically.

> **Testnet timing:** the admin lowered the minimum pay period to **120 ledgers (about 10 minutes)** so you can go through several periods in one sitting. On-chain history only grows with real time: a second payment inside the same period still moves money but is marked *Extra payment · not counted*. The live values are available from `get_config`.

### Recorded on-chain run (current contract)

Every link below goes to a transaction on the deployed contract, from the employment offer to an advance repaid inside a salary:

| Step | Function | Result | Tx |
|---|---|---|---|
| Employer offers the job | `register_employment` | Offer created, not payable yet | [`da526b4a…`](https://stellar.expert/explorer/testnet/tx/da526b4aaacd0e86372074e927803715a15c5d7c3c6da6f234e8195fb9099179) |
| Worker consents | `accept_employment` | Employment active | [`d5b4226d…`](https://stellar.expert/explorer/testnet/tx/d5b4226da02c021f7b2e4f52df4c7f5151e9541813e512b3e8a13338cbaefae1) |
| First salary | `deposit_salary` | 100 = 10 emergency fund (default 10%) + 90 net | [`e05bd1d4…`](https://stellar.expert/explorer/testnet/tx/e05bd1d41654a817610913d97c33eeea830a7d858900057577cbdca315d70b93) |
| Worker raises her savings rate | `set_emergency_fund_ratio` | 10% → 20% | [`9dd29346…`](https://stellar.expert/explorer/testnet/tx/9dd293467afa04f6c032ad2f73e3dce320330221ff938365a2f4efed59ee745a) |
| Emergency withdrawal | `withdraw_emergency` | Funds sent to the worker | [`40bf69dc…`](https://stellar.expert/explorer/testnet/tx/40bf69dc0d33056cf3363db9d39eb56f83c8414929251a89f694a09c4f8f534a) |
| Worker asks for an advance | `request_advance` | 20 USDC, within her credit limit | [`de0b6035…`](https://stellar.expert/explorer/testnet/tx/de0b60357694ec9baceea489e871ec885ab707043b05a6b361d27f80d4b16bfa) |
| Employer approves | `approve_advance` | 20 USDC employer → worker | [`9ccb890e…`](https://stellar.expert/explorer/testnet/tx/9ccb890ee1b3847d2d6d567d26d2037ccf996976d9fe4700b119c3bbba8b78b5) |
| Next salary repays it | `deposit_salary` | 100 = **20 repaid** + 16 fund + 64 net, on time | [`e2a0b69b…`](https://stellar.expert/explorer/testnet/tx/e2a0b69b327871f2ddf6d408fb3b306a5336e1ae81b26b4896ffe7f473b64bb5) |

The worker in this run is [`GBVAZJ…CJUU`](https://domesticpay.vercel.app/passport/GBVAZJ6XD2UFN2ZAKHG6NCD5PDEPGKDM7WE4K33GA7NWI5SAE75YCJUU), currently at **662 / tier B**. These transactions were signed with the Stellar CLI. In the web app, Freighter signs the same contract calls.

### Recorded passkey run (worker without a wallet)

The worker [`CCZ4W7…RUJW`](https://stellar.expert/explorer/testnet/contract/CCZ4W7ZI2WDZKYT5W4FOSU5HHMEDWROB6PT4BAKF3ZZDC5RQXDTURUJW) is a smart account whose only signer is a passkey. She never held XLM or a trustline: every worker call below was signed with WebAuthn, and the `/api/send` relay paid the fee.

| Step | Signed by | Result | Transaction |
|---|---|---|---|
| Account created | passkey + relay | Smart account deployed in ~15 s | [`78927d50…`](https://stellar.expert/explorer/testnet/tx/78927d50f5a21d760b1ddf70d80c197e4dce84788953defabf056165f885672d) |
| Worker asks for an advance | passkey + relay | 1 USDC requested | [`4df85c8e…`](https://stellar.expert/explorer/testnet/tx/4df85c8ed63dc78508ccb16a5bb4eda474ca8e51d5fe4a58f60c8d1dedeafc40) |
| Employer approves | employer | 1 USDC employer → `C…` account | [`083fdbb7…`](https://stellar.expert/explorer/testnet/tx/083fdbb7c5eb042c0a3b24bb7be206e3fc9e30da4ca598f295a1455828fc4a01) |
| Next salary repays it | employer | 5 = **1 repaid** + 0.60 fund + 3.40 net | [`21dd49eb…`](https://stellar.expert/explorer/testnet/tx/21dd49ebeb4b4c85d205e0ed237281989ab87f0e3ed010b884f4af0bf36f83cd) |

Accepting the offer, changing the savings rate and withdrawing from the emergency fund were also signed with the passkey; all appear on the account page.

---

## Screenshots

| Employer dashboard | Worker app |
|---|---|
| ![Employer dashboard with the split preview and payment history](docs/media/employer.webp) | ![Worker app with score, advance request, savings and payments](docs/media/worker.webp) |

![Public credit passport](docs/media/passport.webp)

---

## Credit model (v2)

Everything below is computed inside the contract, in [`credit.rs`](contracts/domesticpay/src/credit.rs). These are pure functions with table tests. The frontend only displays the results.

**Advance limit** (`get_credit_limit`, per employment):

| Counted payments | Limit (share of the average of the last 3 salaries) |
|---|---|
| 0–1 | none |
| 2 | 25% |
| 3–5 | 40% |
| 6+ | 50% |

The limit is **halved** if punctuality is below 80%, and any outstanding advance is subtracted from it. The cap keeps the next salary large enough to repay the advance in full.

**Credit passport** (`get_credit_profile`, across all of the worker's employers):

| Pillar | Weight | Measure |
|---|---|---|
| Punctuality | 40% | On-time payments ÷ counted payments |
| Tenure | 25% | Time since the first counted payment; full credit at 180 days |
| Repayment | 25% | Advances repaid ÷ advances taken (neutral 60% with no advances) |
| Savings | 10% | Emergency fund ÷ average salary, capped at 100% |

The score runs from 0 to 1000. Tiers: **A** ≥ 800 · **B** ≥ 650 · **C** ≥ 500 · **D** below that · **NEW** with fewer than 2 payments.

**Anti-gaming:**
- The worker must accept every employer, so a stranger cannot pay her small amounts late to drag her punctuality down.
- Only one payment per period is scored, and there is a minimum pay period.
- Tenure is measured in ledger time, not in number of payments.

The full rationale is in [`docs/context/04-credit-model.md`](docs/context/04-credit-model.md) and ADR-016 and ADR-017 in [`docs/context/09-decisions.md`](docs/context/09-decisions.md).

---

## Architecture

```
┌──────────────── Next.js 16 web app (Vercel) ─────────────────┐
│ /employer   /worker   /passport/[address]   /                 │
│ Stellar Wallets Kit → Freighter signs (employer, or worker)   │
│ smart-account-kit → worker passkey signs → /api/send relay    │
│ TS bindings generated by stellar-cli (web/packages/domesticpay)│
└───────────────┬──────────────────────────────────────────────┘
                │ simulate + send (Soroban RPC, testnet)
┌───────────────▼──────────────────────────────────────────────┐
│ DomesticPay contract (Rust, soroban-sdk 29)                   │
│ employment · deposit_salary · advances · vault · credit.rs    │
└───────────────┬──────────────────────────────────────────────┘
                │ SEP-41 transfers
        Circle testnet USDC (Stellar Asset Contract)

 /api/send ──► OpenZeppelin Channels (pays the fee for passkey accounts)
```

- **The source of truth is on-chain.** The split preview is a contract simulation. The worker's history, score and limit come from contract reads. Payment results come from the return value or the `SalaryDeposited` event. The frontend never computes a payment result itself.
- **Auth:** every state-changing function calls `require_auth()` on the right party: the employer for paying and approving, the worker for accepting, requesting advances, setting her savings rate and withdrawing, and the admin for config and upgrades. The token is fixed in the constructor and never taken as a parameter.
- **Passkey accounts.**
  - The worker's account can be an OpenZeppelin smart account. Its only signer is her passkey, checked on-chain by a WebAuthn verifier. The contract needs no change: `worker.require_auth()` on a `C…` address runs the account's own check.
  - Her calls go through [`/api/send`](web/app/api/send/route.ts), which forwards them to OpenZeppelin Channels. Channels pays the fee.
  - That relay sponsors only DomesticPay's six worker functions and the creation of new passkey accounts. It simulates each request with its signature before sending it.
  - Details and limits are in [`web/README.md`](web/README.md#worker-passkey-accounts) and ADR-020.
- **Errors are typed** (16 `#[contracterror]` codes) and shown to users in plain English. The app reads simulation diagnostics to tell a USDC error, such as insufficient balance, from a DomesticPay error, since both can use code #10.

Per-folder details are in [`contracts/domesticpay/README.md`](contracts/domesticpay/README.md) (contract API, events, errors) and [`web/README.md`](web/README.md) (frontend).

---

## Run it locally

### Contract

Prerequisites:
- Rust stable, with the target: `rustup target add wasm32v1-none`
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) (tested with 30.1.0)

```bash
cargo test                                   # 65 tests
cargo fmt --all -- --check                   # same checks as CI
cargo clippy --all-targets -- -D warnings
stellar contract build                       # -> target/wasm32v1-none/release/domesticpay.wasm
```

Deploy your own copy to testnet and exercise it:

```bash
./scripts/deploy.sh          # creates and funds an "admin" identity if missing, deploys, writes deployments/testnet.json
./scripts/bindings.sh        # regenerates the TS bindings in web/packages/domesticpay
./scripts/smoke-test.sh      # offer → accept → salary, with testnet USDC bought on the DEX
./scripts/e2e-advance.sh     # advance request/approve → auto-repayment → ratio change → emergency withdrawal
```

`smoke-test.sh` and `e2e-advance.sh` accept `EMPLOYER_ID` and `WORKER_ID` to use other Stellar CLI identities.

### Web app

Requires [bun](https://bun.sh):

```bash
cd web
bun install          # also builds the generated contract bindings (postinstall)
bun run dev          # http://localhost:3000
```

The defaults already point at the testnet contract above. To target your own deployment, see [`web/README.md`](web/README.md#environment-variables).

---

## Repository layout

```text
domesticpay/
├── contracts/domesticpay/src/
│   ├── lib.rs          # entrypoints: employment, deposit_salary, advances, vault, admin
│   ├── credit.rs       # pure credit limit + score (table-tested)
│   ├── types.rs        # constants, storage keys, contract types
│   ├── errors.rs       # #[contracterror] codes
│   ├── events.rs       # #[contractevent] definitions
│   ├── storage.rs      # typed storage helpers and TTL extension
│   └── test/           # admin, advance, constructor, credit, deposit, emergency, employment
├── web/                # Next.js app (see web/README.md)
├── scripts/            # deploy, bindings, smoke test, end-to-end advance flow, upgrade
├── deployments/        # testnet.json: contract id, wasm hash, token
├── docs/context/       # product brief, architecture, contract spec, credit model, ADRs
└── .github/workflows/  # CI
```

## Built during the hackathon

- The git history starts on **15 Dec 2026**, inside the submission window. The first commit holds only the planning documents (`docs/context/`). Every line of contract, web and script code was written afterwards, in small commits. No code was imported from earlier projects.
- Design decisions are recorded as ADRs in [`docs/context/09-decisions.md`](docs/context/09-decisions.md).
- Development was assisted by AI coding agents. Their co-authorship appears in the commit history.

## Limitations and roadmap

**Current limitations:**
- **Testnet only.** The contract is unaudited.
- **Amounts are public**, as on any Stellar account (ADR-008).
- **Advances are funded by each employer.** There is no shared liquidity pool yet.
- **Passkey accounts on a new device** need the public smart-account indexer to report how the account was created. For brand-new accounts that report was lagging on 2026-12-18, so the sign-in only works in the browser that created the account until it catches up.
- **No outgoing transfers from the app yet.** A passkey account can receive salaries and withdraw its emergency fund, but sending USDC elsewhere needs a "Send" screen (the kit supports it).

**Next:**
- **A "Send" screen for passkey accounts**, plus a recovery passkey or an employer co-signer as a backup signer.
- **Local cash-out ramps** (for example SEP-24 anchors), so USDC can become local currency.
- **A liquidity pool** for larger advances, priced from the passport.
- **Lender integrations** that read `get_credit_profile` directly from their own contracts.

## License

[MIT](LICENSE) © 2026 Maurezg7
