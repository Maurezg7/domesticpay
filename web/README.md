# DomesticPay web

This is the Next.js app for DomesticPay. Live at **https://domesticpay.vercel.app** (Stellar testnet).

It has three surfaces on one contract:

| Route | Who | What |
|---|---|---|
| `/employer` | Employer | Connect a wallet, offer a job, pay salaries with a contract-simulated split preview, approve or decline advances, see each worker's payment history. |
| `/worker` | Worker | Sign in with a **passkey** (or Freighter), accept offers, see the score and its 4 pillars, request or cancel an advance, set the savings share (5–30%), withdraw from the emergency fund, share the pay code (text or QR). |
| `/passport/[address]` | Anyone | A public credit passport, server-rendered from `get_credit_profile`. It needs no wallet and can be printed. |
| `/` | Visitors | Landing page. It shows the passport of a demo worker read live from the contract (cached for 5 minutes). |
| `/api/send` | Server | Fee-sponsoring relay for passkey accounts (see below). The app's only server route. |

## Worker passkey accounts

A worker can sign in with her fingerprint, face or screen lock instead of a wallet extension:

1. **Create my account** makes a passkey on her device and deploys an [OpenZeppelin smart account](https://github.com/OpenZeppelin/stellar-contracts) (`C…`) whose only signer is that passkey, through [smart-account-kit](https://github.com/stellar/smart-account-kit). Her pay code is that `C…` address.
2. **Every worker action** (accept an offer, request an advance, change or withdraw her savings) is authorized by a passkey signature, so the contract's `worker.require_auth()` runs the smart account's WebAuthn check on-chain.
3. **She pays no fees and needs no XLM.** [`app/api/send`](app/api/send/route.ts) forwards the signed call to [OpenZeppelin Channels](https://docs.openzeppelin.com/relayer/guides/stellar-channels-guide), whose channel accounts pay the fee. A contract address can hold USDC without a trustline, so the employer pays her directly.

The relay is fail-closed. It sponsors only the six worker functions of the DomesticPay contract, called by a smart account on the pinned WASM for its own address, plus the deployment of new passkey accounts. Before any request reaches the relayer, the relay:

- simulates it with the signed authorization;
- caps its resource fee at 1 XLM;
- rate-limits it per IP;
- rejects it if it comes from another origin.

[`lib/passkey.ts`](lib/passkey.ts) holds the client side. The kit runs on `@stellar/stellar-sdk` 17 while the generated bindings use 16, so each call is rebuilt with SDK 17 from the bindings' contract spec.

Known limit: signing in on a **new device** (for example a passkey synced to another phone) needs the public smart-account indexer to report how the account was created. For accounts created on 2026-12-18 it still answered `missing_birth`, so the kit refuses that connection by design. Signing in again in the same browser works.

## The frontend never invents money

- **Payment results** come from the contract: the split preview is a simulation of `deposit_salary`, and receipts come from its return value.
- **History, score and limits** come from contract reads.
- **The decorative 3D stages** on the disconnected screens show no amounts at all.
- **Errors** are mapped from the contract's typed error codes. A USDC token error is told apart from a DomesticPay error by reading the simulation's diagnostic events ([`lib/tx.ts`](lib/tx.ts), [`lib/errors.ts`](lib/errors.ts)).

## Run

Requires [bun](https://bun.sh).

```bash
bun install      # postinstall compiles the generated bindings in packages/domesticpay
bun run dev      # http://localhost:3000
bun run lint
bun run build
```

A worker can sign in with a passkey: localhost counts as a secure origin, so it works in dev. Employers, and workers who prefer a wallet, use [Freighter](https://www.freighter.app/) on **Testnet**. Those accounts need XLM from Friendbot and a USDC trustline. The root [README](../README.md#try-it-about-5-minutes) walks through the full flow.

## Environment variables

All are public (`NEXT_PUBLIC_*`) and default to the testnet deployment, so a fresh clone works with no `.env`. Set them in `.env.local` locally, or in your hosting provider's settings.

```bash
NEXT_PUBLIC_NETWORK=testnet
NEXT_PUBLIC_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_NETWORK_PASSPHRASE=Test SDF Network ; September 2015
NEXT_PUBLIC_DOMESTICPAY_CONTRACT_ID=CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY
NEXT_PUBLIC_USDC_CONTRACT_ID=CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
```

The USDC id is used to read balances. On networks other than testnet it has no default and must be set.

Passkey accounts take four more optional settings. Each one falls back to its testnet value when it is unset or empty:

```bash
NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH=c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1  # stellar-accounts v0.8.0
NEXT_PUBLIC_WEBAUTHN_VERIFIER_ADDRESS=CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F
RELAYER_URL=https://channels.openzeppelin.com/testnet   # server only
RELAYER_API_KEY=                                        # server only, optional on testnet
```

- The first two values come from the smart-account-kit deployment records, and both were checked on-chain.
- Without `RELAYER_API_KEY`, the server requests a free testnet key from the relayer's public `/gen` endpoint the first time it needs one, as the kit's reference proxy does. A key generated at `https://channels.openzeppelin.com/testnet/gen` and set here avoids that step.
- `RELAYER_API_KEY` must never get a `NEXT_PUBLIC_` prefix.

## Deploy (Vercel)

1. Import the repository and set **Root Directory** to `web`. Vercel detects Next.js and bun.
2. Add the five variables above. The passkey settings are optional on testnet.
3. Deploy. Every push to `main` redeploys.

## Structure

```text
web/
├── app/
│   ├── page.tsx                  # landing (reads the demo passport, revalidates every 5 min)
│   ├── employer/                 # EmployerPanel, SplitPreview
│   ├── worker/                   # WorkerApp (passkey or Freighter sign-in)
│   ├── api/send/                 # fee-sponsoring relay for passkey accounts (server)
│   ├── passport/[address]/       # public passport (force-dynamic) + loading state
│   ├── components/               # SiteHeader (floating glass nav), SiteFooter
│   └── globals.css               # Tailwind v4 theme, motion, reduced-motion and forced-colors fallbacks
├── components/                   # hero-scene (three.js), landing-story, score-orbit, app-stage, split-layers…
├── lib/
│   ├── contract.ts               # network config, read-only client
│   ├── wallet.ts                 # Stellar Wallets Kit (Freighter API), session restore
│   ├── passkey.ts                # smart-account-kit: create / sign in / sign with a passkey
│   ├── tx.ts                     # simulate → sign → send, error decoding
│   ├── employer.ts · worker.ts   # typed calls per role
│   ├── errors.ts · format.ts     # contract error messages, USDC formatting
│   └── stubs/                    # keeps the kit's unused wallet-adapter registry out of the bundle
└── packages/domesticpay/         # TS bindings generated by `stellar contract bindings` (do not edit)
```

## Stack

| Area | Tools |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| Styling and motion | Tailwind CSS 4, three.js for the landing hero, anime.js for motion |
| Stellar | `@creit-tech/stellar-wallets-kit`, with bindings generated by stellar-cli on top of `@stellar/stellar-sdk` |
| Passkeys | `smart-account-kit` 0.11 (OpenZeppelin smart accounts, WebAuthn), OpenZeppelin Channels for fee sponsoring |

To regenerate the bindings after a contract change:

```bash
../scripts/bindings.sh
```

## Accessibility and responsiveness

- **Layout** goes from 390 px phones up to 2560 px monitors. Wide dashboards use multi-column grids, and type is scaled up on monitors 1920 px and wider.
- **Reduced motion** is respected: the 3D scenes and tilt effects stop.
- **Forced colors** (high-contrast modes) get fallbacks.
- **Coarse pointers** (touch screens) do not get the pointer tilt.
- **Text** has visible focus states, and the dark text variants meet contrast requirements.
