# DoraHacks BUIDL — copy-paste kit

Everything needed to fill in the BUIDL page for **Stellar Hacks: Full Orbit**. Copy each block into the matching field.

---

## Name

DomesticPay

## Tagline / one-liner (≤ 140 chars)

Payroll for domestic workers on Stellar: one atomic payment repays advances, saves for emergencies and builds a public credit passport.

## Logo and images

- **Logo:** [`web/public/brand/icon-512.png`](../../web/public/brand/icon-512.png)
- **Gallery:** the four screenshots in [`docs/media/`](../media/): landing, employer, worker, passport.

## Links

| Field | Value |
|---|---|
| GitHub | https://github.com/Maurezg7/domesticpay |
| Website / demo | https://domesticpay.vercel.app |
| Demo video | https://youtu.be/5Ceozet2NY0 |
| Contract on stellar.expert | https://stellar.expert/explorer/testnet/contract/CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY |

## Tags

`Stellar` `Soroban` `USDC` `Payments` `Payroll` `Credit Score` `Financial Inclusion` `DeFi` `Latin America` `Passkeys` `Smart Accounts`

---

## Description (paste as Markdown)

### The problem

**14.6 million people** do paid domestic work in Latin America and the Caribbean, and **more than 3 in 4 work informally** (ILO, 2025). About 89% are women.

They are paid in cash, with no payslip, so they have no proof of income. Banks turn them away. Every emergency ends with an informal lender at abusive rates, and there are no savings to fall back on.

### What DomesticPay does

The employer pays the salary in USDC. In **one atomic Soroban transaction**, the DomesticPay contract:

1. **Repays any open salary advance** automatically, by net-off.
2. **Moves 5–30% into the worker's emergency fund**. She picks the percentage and can withdraw at any time.
3. **Sends her the rest.**

If any step fails, nothing moves. Every payment checks `gross == repaid + emergency + net`.

Each salary adds to an on-chain history. The contract turns it into a **public credit passport** (`get_credit_profile`), a 0–1000 score built from four pillars:

| Pillar | Weight |
|---|---|
| Punctuality | 40% |
| Tenure | 25% |
| Advance repayment | 25% |
| Savings | 10% |

Any bank, microlender or Soroban contract can read the passport with no API key and no permission. The same history unlocks **interest-free salary advances**. The employer funds them with one signature, and the next salary repays them on its own.

### No wallet needed: passkey sign-in

A domestic worker should not have to manage a seed phrase or buy XLM. On `/worker` she taps **Create my account** and confirms with her fingerprint, face or screen lock:

- Her account is an **OpenZeppelin smart account** (`C…`) whose only signer is that passkey, checked on-chain by a WebAuthn verifier.
- It holds USDC with **no trustline**, and **DomesticPay pays the network fees** through a relay (OpenZeppelin Channels).
- The relay is fail-closed: it sponsors only DomesticPay's six worker functions and the creation of new passkey accounts, simulates every request with its signature, and caps the fee.
- **The contract needed no change:** `worker.require_auth()` on a `C…` address runs the account's own check. Freighter still works for workers who prefer a wallet.

### Why it's hard to game

- **The worker must accept each employer.** A stranger cannot pay her small amounts late to lower her punctuality.
- **One counted payment per period,** with a minimum pay period.
- **Tenure is measured in ledger time,** so paying faster does not inflate it.
- **Every rule lives in the contract.** The web app never computes a payment result. Its split preview is a contract simulation, and its receipts are the contract's return values.

### Proof that it works (testnet)

- **Contract:** `CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY`
- **Salary that repaid an advance:** 100 USDC = 20 repaid + 16 emergency fund + 64 net, in one tx: https://stellar.expert/explorer/testnet/tx/e2a0b69b327871f2ddf6d408fb3b306a5336e1ae81b26b4896ffe7f473b64bb5
- **Advance approved,** 20 USDC from employer to worker: https://stellar.expert/explorer/testnet/tx/9ccb890ee1b3847d2d6d567d26d2037ccf996976d9fe4700b119c3bbba8b78b5
- **Advance requested** by the worker, within her credit limit: https://stellar.expert/explorer/testnet/tx/de0b60357694ec9baceea489e871ec885ab707043b05a6b361d27f80d4b16bfa
- **First salary,** 100 = 10 emergency fund + 90 net: https://stellar.expert/explorer/testnet/tx/e05bd1d41654a817610913d97c33eeea830a7d858900057577cbdca315d70b93
- **Worker consent** (`accept_employment`): https://stellar.expert/explorer/testnet/tx/d5b4226da02c021f7b2e4f52df4c7f5151e9541813e512b3e8a13338cbaefae1
- **Live passport** for that worker (score 662, tier B): https://domesticpay.vercel.app/passport/GBVAZJ6XD2UFN2ZAKHG6NCD5PDEPGKDM7WE4K33GA7NWI5SAE75YCJUU

- **Passkey worker** (no XLM, no trustline, fees sponsored): account created https://stellar.expert/explorer/testnet/tx/78927d50f5a21d760b1ddf70d80c197e4dce84788953defabf056165f885672d · advance requested with a passkey https://stellar.expert/explorer/testnet/tx/4df85c8ed63dc78508ccb16a5bb4eda474ca8e51d5fe4a58f60c8d1dedeafc40 · next salary repaid it (5 = 1 repaid + 0.60 fund + 3.40 net) https://stellar.expert/explorer/testnet/tx/21dd49ebeb4b4c85d205e0ed237281989ab87f0e3ed010b884f4af0bf36f83cd

The full tables are in the README.

### How it's built

- **Contract:** Rust with soroban-sdk 29.
  - Typed errors and events.
  - Pure, table-tested credit math.
  - TTL management.
  - 65 tests.
  - CI runs rustfmt, clippy `-D warnings`, the tests and the Wasm build.
- **Token:** Circle testnet USDC (SAC), fixed in the constructor.
- **Web:** Next.js 16 on Vercel.
  - Stellar Wallets Kit with Freighter for employers.
  - smart-account-kit passkeys for workers, with a server relay (`/api/send`) that sponsors fees.
  - TS bindings generated by stellar-cli.
  - Three surfaces: employer dashboard, worker app and public passport.
- **Scripts:** deploy, bindings, an on-chain smoke test and an end-to-end advance flow.

### What's next

- **A "Send" screen and a backup signer** for passkey accounts (a recovery passkey or the employer as co-signer).
- **Local cash-out ramps** through anchors.
- **A liquidity pool** for larger advances, priced from the passport.
- **Lender integrations** that read the passport directly.

### Built during the hackathon

- **Git history:** it starts on 15 Dec 2026. The first commit holds only the planning docs, and all code came after it, in small commits.
- **Decisions:** recorded as ADRs in `docs/context/09-decisions.md`.
- **AI assistance:** development used AI coding agents, and their co-authorship appears in the commits.

---

## Before you press submit

- [x] Video uploaded to YouTube (public or unlisted) and linked here and in the README.
- [ ] Repository is public. Check that https://github.com/Maurezg7/domesticpay opens in a private window.
- [ ] https://domesticpay.vercel.app loads and Freighter (Testnet) connects on `/employer`.
- [ ] `/worker` → **Create my account** works on a phone with a real passkey.
- [ ] Logo and screenshots uploaded to the BUIDL page.
- [ ] Submitted before **29 Dec 2026, 20:00 UTC (17:00 Argentina)**.
