# 08 — Stack, versiones y valores de red

> Verificado el 15/12/2026. Las versiones cambian rápido en Stellar: **antes de instalar, confirmá la última versión**
> (`cargo search soroban-sdk`, `stellar --version`, `npm view <pkg> version`). Si algo de acá no coincide con la realidad, la realidad gana:
> actualizá este archivo.

## Red

| Item | Valor |
|---|---|
| Red de desarrollo | **Testnet** |
| Protocolo testnet | 30 (desde el 3/11/2026). Mainnet en 29. |
| RPC | `https://soroban-testnet.stellar.org` |
| Horizon | `https://horizon-testnet.stellar.org` |
| Passphrase | `Test SDF Network ; September 2015` |
| Friendbot | `https://friendbot.stellar.org` (o `stellar keys generate <name> --network testnet --fund`) |
| Explorador | `https://stellar.expert/explorer/testnet` |

## Contrato (Rust)

| Herramienta | Versión / nota |
|---|---|
| Rust | stable reciente; target **`wasm32v1-none`** (`rustup target add wasm32v1-none`) |
| `soroban-sdk` | **29.x** recomendado (la implementación de referencia está verificada con 29.0.1: 10 tests en verde, clippy limpio). Ya existe 30.0.0 en crates.io (testnet está en protocolo 30); 29 funciona en testnet y en mainnet (P29), por eso se prefiere. |
| Stellar CLI (`stellar`) | **v28+**; instalado 30.1.0 (binario oficial de GitHub Releases) |
| Build | `stellar contract build` → `target/wasm32v1-none/release/domesticpay.wasm` |

`Cargo.toml` del contrato:
```toml
[package]
name = "domesticpay"
version = "0.1.0"
edition = "2021"
publish = false

[lib]
crate-type = ["lib", "cdylib"]
doctest = false

[dependencies]
soroban-sdk = { workspace = true }

[dev-dependencies]
soroban-sdk = { workspace = true, features = ["testutils"] }
```
`Cargo.toml` del workspace:
```toml
[workspace]
resolver = "2"
members = ["contracts/*"]

[workspace.dependencies]
soroban-sdk = "29"

[profile.release]
opt-level = "z"
overflow-checks = true
debug = 0
strip = "symbols"
debug-assertions = false
panic = "abort"
codegen-units = 1
lto = true

[profile.release-with-logs]
inherits = "release"
debug-assertions = true
```

Cambios de API a tener en cuenta (SDK ≥ 23/25):
- Eventos con `#[contractevent]` + `.publish(&env)` (no usar el viejo `env.events().publish` salvo que el compilador lo exija).
- Constructor `__constructor` (se ejecuta en el deploy; args después de `--` en `stellar contract deploy`).
- En `TokenInterface::transfer`, el destino es `MuxedAddress`, pero `token::Client::transfer` acepta un `Address` (o `&Address`) como destino
  por conversión automática (verificado en 29.0.1).
- `upgrade`: usar `env.deployer().update_current_contract(ContractExecutable::Wasm(hash))`; `update_current_contract_wasm` está deprecado.
- En tests: `env.register(Contract, (args,))` y `env.register_stellar_asset_contract_v2(admin)`.

## USDC en testnet

| Item | Valor |
|---|---|
| Emisor (Circle, testnet) | `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` |
| Contrato SAC (C-address) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` → **verificar** con `stellar contract id asset --asset USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5 --network testnet` |
| Faucet | ~~https://faucet.circle.com~~: al 16/12/2026 ya no lista Stellar. Se compra USDC de testnet con XLM de Friendbot en el DEX de testnet: trustline + `stellar tx new path-payment-strict-receive --send-asset native --dest-asset USDC:<emisor>` (~0.43 XLM por USDC). Ver `scripts/smoke-test.sh`. |
| Decimales | 7 |

- Cuentas clásicas (`G...`, ej. el empleador) **necesitan trustline** a USDC antes de recibir del faucet.
- Direcciones de contrato (`C...`, ej. la smart account de la trabajadora y el contrato DomesticPay) **no necesitan trustline** para tener saldo de un SAC.
- Fallback si el faucet falla: emitir un asset propio (`TUSD`) y desplegar su SAC (ver skill `stellar-testnet-deploy`).
  Para la demo final, preferir USDC real de testnet ("cero simulaciones").

## Frontend

| Paquete | Nota |
|---|---|
| Node | **22+** |
| `next`, `react`, `typescript`, `tailwindcss` | últimas estables |
| `@stellar/stellar-sdk` | **v16+** (ESM, ya incluye `stellar-base`; desinstalar `@stellar/stellar-base` si aparece) |
| `@creit-tech/stellar-wallets-kit` | **v2, desde JSR**: `npx jsr add @creit-tech/stellar-wallets-kit` (API estática: `StellarWalletsKit.init(...)`) |
| `smart-account-kit` | Passkeys sobre smart accounts de OpenZeppelin (`pnpm add smart-account-kit`) |
| `@openzeppelin/relayer-plugin-channels` | Cliente del relayer (solo en `/api/send`, del lado servidor) |
| Bindings | `stellar contract bindings typescript --network testnet --id domesticpay --output-dir web/packages/domesticpay` |

## Passkeys / smart accounts — valores que NO hay que inventar

Smart Account Kit necesita para testnet:
- `accountWasmHash` — hash del wasm del contrato Smart Account de OpenZeppelin.
- `webauthnVerifierAddress` — contrato verificador secp256r1/WebAuthn.

Valores en uso (verificados el 18 dic 2026; ver ADR-020):

| Item | Valor | Fuente |
|---|---|---|
| `smart-account-kit` | `0.11.1` (ahora en `github.com/stellar/smart-account-kit`) | npm |
| `accountWasmHash` | `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` (stellar-accounts v0.8.0) | `docs/deployments-stellar-accounts-0.8-2026-10-25.md`; `stellar contract fetch --wasm-hash` da el mismo sha256 |
| `webauthnVerifierAddress` | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` (wasm `e63a030d…`) | `docs/deployments-protocol-27-2026-07-09.md` + `demo/.env.example`; verificado on-chain |
| Protocolo de testnet | 30 | `getNetwork` |

Relayer testnet: `https://channels.openzeppelin.com/testnet`.
- **API key:** gratis con `GET /gen`, que responde `{ "apiKey": … }`. `/api/send` la pide sola si falta `RELAYER_API_KEY`.
- **Protocolo:** `POST /` con `{ "params": { "func", "auth" } }` y `Authorization: Bearer <key>`. Es el mismo protocolo que usa `@openzeppelin/relayer-plugin-channels`. No instalamos ese paquete, que arrastra `@actions/exec` y el SDK del relayer.

## Skills y docs oficiales para agentes

- Skills oficiales de Stellar: https://skills.stellar.org (repo `stellar/stellar-dev-skill`): `smart-contracts`, `dapp`, `assets`, `data`, `standards`.
- Docs con `llms.txt`: https://developers.stellar.org
- Guía de smart wallets: https://developers.stellar.org/docs/build/guides/contract-accounts/smart-wallets
- Guía comunitaria de errores comunes en Soroban: `mariaelisaaraya/stellar-security-guide` (listada en skills.stellar.org).
