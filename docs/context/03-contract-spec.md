# 03 — Especificación normativa del contrato `domesticpay`

> Este documento es **normativo**: si el código y este archivo difieren, se corrige uno de los dos y se deja constancia en
> `09-decisions.md`. Nombres de funciones del PDF original conservados: `deposit_salary`, `set_emergency_fund_ratio`,
> `request_advance`, `approve_advance`, `get_history`, más `get_credit_profile`.

## Convenciones

- Montos: `i128` en la unidad mínima del token. USDC en Stellar tiene **7 decimales** → `1 USDC = 10_000_000`.
- Porcentajes: `u32` en **bps** (`10_000 = 100%`).
- Tiempo: **número de ledger** (`env.ledger().sequence()`, `u32`). Además se guarda `env.ledger().timestamp()` (`u64`) para mostrar fechas.
  Referencia: ~17.280 ledgers por día (≈5 s por ledger). No hardcodear la duración en la UI: mostrar el timestamp.
- Todas las funciones que cambian estado devuelven `Result<_, Error>` (excepto `__constructor` y `upgrade`).
- Toda escritura en storage persistente extiende su TTL (`TTL_THRESHOLD = 30 días`, `TTL_EXTEND_TO = 60 días`, a `17_280` ledgers/día) y toda función pública (incluidos getters) extiende el TTL de `instance()` (`Admin`, `Token`, `Config`).

## Constantes (en `types.rs` o `lib.rs`)

```rust
pub const BPS_DENOM: i128 = 10_000;
pub const DEFAULT_RATIO_BPS: u32 = 1_000;   // 10% al fondo de emergencia por defecto
pub const MIN_RATIO_BPS: u32 = 500;         // ahorro forzoso mínimo: 5%
pub const MAX_RATIO_BPS: u32 = 3_000;       // máximo: 30%
pub const DEFAULT_GRACE_BPS: u32 = 2_000;   // tolerancia de puntualidad: 20% del período
pub const RECENT_WINDOW: u32 = 3;           // pagos recientes para promediar
pub const DAY_LEDGERS: u32 = 17_280;
pub const MIN_PERIOD_LEDGERS: u32 = DAY_LEDGERS;        // default de Config.min_period_ledgers
pub const SCORE_FULL_TENURE_LEDGERS: u32 = 180 * DAY_LEDGERS; // antigüedad completa (modelo v2)
pub const MAX_PENDING_OFFERS: u32 = 10;
pub const MAX_HISTORY_PAGE: u32 = 50;
```
Los valores de ratio y gracia viven en `Config` (instance storage) para que el admin pueda ajustarlos; las constantes son los defaults.

## Tipos (`types.rs`)

```rust
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,                       // instance: Address
    Token,                       // instance: Address (USDC SAC)
    Config,                      // instance: Config
    Employment(Address, Address),// persistent: (employer, worker) -> Employment
    WorkerEmployers(Address),    // persistent: worker -> Vec<Address> (relaciones aceptadas)
    PendingEmployers(Address),   // persistent: worker -> Vec<Address> (ofertas sin responder, máx. 10)
    Stats(Address),              // persistent: worker -> WorkerStats
    Vault(Address),              // persistent: worker -> i128 (saldo del fondo de emergencia)
    Ratio(Address),              // persistent: worker -> u32 (bps)
    Advance(Address, Address),   // persistent: (employer, worker) -> Advance
    PayCount(Address),           // persistent: worker -> u32
    Pay(Address, u32),           // persistent: (worker, index) -> PaymentRecord
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub min_ratio_bps: u32,
    pub max_ratio_bps: u32,
    pub default_ratio_bps: u32,
    pub grace_bps: u32,
    pub min_period_ledgers: u32, // período mínimo que un empleador puede registrar
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Employment {
    pub employer: Address,
    pub worker: Address,
    pub salary: i128,              // sueldo pactado por período (referencia)
    pub period_ledgers: u32,       // duración del período de pago en ledgers
    pub start_ledger: u32,
    pub last_deposit_ledger: u32,  // 0 si nunca pagó
    pub deposits: u32,
    pub on_time_deposits: u32,
    pub total_paid: i128,          // suma de gross
    pub recent: Vec<i128>,         // últimos RECENT_WINDOW gross (FIFO)
    pub active: bool,
    pub accepted: bool, // la trabajadora aceptó; recién entonces se puede pagar y suma al score
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WorkerStats {
    pub first_ledger: u32,         // ledger del primer pago recibido (0 = nunca)
    pub total_deposits: u32,
    pub on_time_deposits: u32,
    pub total_gross: i128,
    pub advances_taken: u32,       // adelantos aprobados
    pub advances_repaid: u32,      // adelantos saldados por completo
    pub total_advanced: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum AdvanceStatus { Requested, Active, Repaid, Rejected, Cancelled }

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Advance {
    pub employer: Address,
    pub worker: Address,
    pub amount: i128,
    pub outstanding: i128,
    pub status: AdvanceStatus,
    pub requested_ledger: u32,
    pub approved_ledger: u32,      // 0 si no aprobado
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaymentRecord {
    pub employer: Address,
    pub gross: i128,
    pub repaid: i128,
    pub emergency: i128,
    pub net: i128,
    pub ledger: u32,
    pub timestamp: u64,
    pub on_time: bool,
    pub counted: bool, // false para pagos extra del mismo período (no suman al historial)
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CreditProfile {
    pub worker: Address,
    pub score: u32,                // 0..=1000
    pub tier: Symbol,              // "A" | "B" | "C" | "D" | "NEW"
    pub tenure_ledgers: u32,       // 0 si first_ledger == 0; si no, ledger actual - first_ledger
    pub total_deposits: u32,
    pub on_time_deposits: u32,
    pub punctuality_bps: u32,
    pub total_income: i128,
    pub avg_income: i128,          // total_gross / total_deposits
    pub advances_taken: u32,
    pub advances_repaid: u32,
    pub repayment_bps: u32,        // 6_000 (neutro) si advances_taken == 0
    pub tenure_bps: u32,           // componente T del score: tiempo desde el primer pago contado (04-credit-model.md)
    pub savings_bps: u32,          // componente S del score (04-credit-model.md)
    pub vault_balance: i128,
    pub active_employers: u32,
    pub issued_at_ledger: u32,
    pub issued_at_timestamp: u64,
    pub version: u32,              // versión del modelo de score (empezar en 1)
}
```

## Errores (`errors.rs`)

```rust
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvalidPeriod = 2,
    SameAddress = 3,
    EmploymentExists = 4,
    EmploymentNotFound = 5,
    EmploymentInactive = 6,
    RatioOutOfBounds = 7,
    AdvanceAlreadyOpen = 8,      // ya hay un Requested o Active para ese par
    NoPendingAdvance = 9,
    ExceedsCreditLimit = 10,
    InsufficientHistory = 11,
    InsufficientVault = 12,
    InvalidConfig = 13,
    EmploymentNotAccepted = 14,
    TooManyPendingOffers = 15,
    NoPendingOffer = 16,
}
```

## Funciones públicas

### Auth requerida

| Función | `require_auth()` sobre |
|---|---|
| `__constructor` | — (se ejecuta en el deploy) |
| `register_employment` | `employer` |
| `end_employment` | `employer` |
| `accept_employment` | `worker` |
| `decline_employment` | `worker` |
| `set_emergency_fund_ratio` | `worker` |
| `deposit_salary` | `employer` |
| `request_advance` | `worker` |
| `cancel_advance` | `worker` |
| `approve_advance` | `employer` |
| `reject_advance` | `employer` |
| `withdraw_emergency` | `worker` |
| `set_config`, `upgrade` | `admin` |
| getters (`get_*`, `token`) | ninguna |

### Firmas y comportamiento

```rust
fn __constructor(env: Env, admin: Address, token: Address);
```
Guarda `Admin`, `Token` y `Config` con los defaults. No puede volver a ejecutarse.

```rust
fn register_employment(env: Env, employer: Address, worker: Address, salary: i128, period_ledgers: u32) -> Result<(), Error>;
```
- `employer != worker` (`SameAddress`), `salary > 0` (`InvalidAmount`), `period_ledgers >= max(1, cfg.min_period_ledgers)` (`InvalidPeriod`).
- Solo crea una **oferta**: `accepted = false`. El empleador se agrega a `PendingEmployers(worker)` (máx. `MAX_PENDING_OFFERS`, si no `TooManyPendingOffers`).
  No se puede pagar ni suma al pasaporte hasta que la trabajadora llame `accept_employment`.
- Si ya existe un Employment **activo** para el par → `EmploymentExists`. Si existe inactivo, se reactiva conservando el historial (actualiza `salary`, `period_ledgers` y `active = true`; mantiene `start_ledger`).
- Al reactivar, `accepted` vuelve a `false`: las condiciones nuevas también requieren aceptación.
- Evento `EmploymentRegistered`.

```rust
fn accept_employment(env: Env, worker: Address, employer: Address) -> Result<(), Error>;
fn decline_employment(env: Env, worker: Address, employer: Address) -> Result<(), Error>;
fn get_pending_employers(env: Env, worker: Address) -> Vec<Address>;
```
- Ambas requieren una oferta activa sin aceptar (`NoPendingOffer`) y la quitan de `PendingEmployers`.
- `accept`: `accepted = true`, agrega `employer` a `WorkerEmployers(worker)` si no estaba. Evento `EmploymentAccepted`.
- `decline`: `active = false`. Evento `EmploymentDeclined`.
- `end_employment` sobre una oferta sin aceptar la retira de `PendingEmployers`.
- `request_advance` y `approve_advance` también exigen `accepted` (`EmploymentNotAccepted`).

```rust
fn end_employment(env: Env, employer: Address, worker: Address) -> Result<(), Error>;
```
- Requiere que el Employment exista (`EmploymentNotFound`); marca `active = false` (idempotente si ya estaba inactivo). Falla con `AdvanceAlreadyOpen` si hay un adelanto `Active` con saldo (no se puede terminar con deuda; ver ADR-007).

```rust
fn set_emergency_fund_ratio(env: Env, worker: Address, ratio_bps: u32) -> Result<(), Error>;
```
- `min_ratio_bps <= ratio_bps <= max_ratio_bps` o `RatioOutOfBounds`. Evento `RatioUpdated`.
- Si nunca se configuró, el ratio efectivo es `default_ratio_bps`.

```rust
fn deposit_salary(env: Env, employer: Address, worker: Address, amount: i128) -> Result<PaymentRecord, Error>;
```
Algoritmo **exacto**:
1. `employer.require_auth()`; `amount > 0`; Employment existe (`EmploymentNotFound`), activo (`EmploymentInactive`) y aceptado (`EmploymentNotAccepted`).
2. `now = env.ledger().sequence()`, `timestamp = env.ledger().timestamp()`.
3. Puntualidad (aritmética en `u64` para evitar overflow): `on_time = emp.last_deposit_ledger == 0 || now <= emp.last_deposit_ledger + emp.period_ledgers + grace`,
   con `grace = emp.period_ledgers * cfg.grace_bps / 10_000`.
   Conteo: `counted = emp.last_deposit_ledger == 0 || now + grace >= emp.last_deposit_ledger + emp.period_ledgers`
   (un solo pago contado por período; se admite pagar hasta `grace` antes).
4. Repago: si existe `Advance(employer, worker)` con `status == Active`:
   `repaid = min(adv.outstanding, amount)`; `adv.outstanding -= repaid`; si queda en 0 → `status = Repaid`, `stats.advances_repaid += 1`
   y evento `AdvanceRepaid` (con `amount: adv.amount`, el monto total del adelanto). Si no hay adelanto activo: `repaid = 0`.
5. `remaining = amount - repaid`.
6. `emergency = remaining.checked_mul(ratio_bps) / 10_000` (o `InvalidAmount` si hay overflow; división entera → redondea hacia abajo).
7. `net = remaining - emergency`.
8. Transferencias (token fijo del constructor):
   - si `emergency > 0`: `token.transfer(employer, contract_address, emergency)` y `Vault(worker) += emergency`.
   - si `net > 0`: `token.transfer(employer, worker, net)`.
   - `repaid` **no se transfiere** (net-off: el empleador fondeó el adelanto; ver ADR-002).
9. `total_paid += amount` siempre. **Solo si `counted`**: `Employment` (deposits, on_time_deposits, last_deposit_ledger = now,
   `recent` FIFO de tamaño 3) y `WorkerStats` (first_ledger si era 0, total_deposits, on_time_deposits, total_gross).
   Siempre: `PayCount` y `Pay(worker, idx)` (con `counted`).
10. Evento `SalaryDeposited`. Devolver el `PaymentRecord`.

**Invariantes que los tests deben verificar:** `gross == repaid + emergency + net`; saldo del contrato == suma de vaults;
`emergency >= 0`, `net >= 0`; un pago nunca deja `outstanding < 0`.

```rust
fn request_advance(env: Env, worker: Address, employer: Address, amount: i128) -> Result<Advance, Error>;
```
- `worker.require_auth()`; `amount > 0`; Employment activo.
- No debe existir un Advance en `Requested` o `Active` para el par (`AdvanceAlreadyOpen`).
- `limit = credit_limit(worker, employer)`; si `limit == 0` → `InsufficientHistory`; si `amount > limit` → `ExceedsCreditLimit`.
- Crea `Advance{ status: Requested, outstanding: 0, ... }`. Evento `AdvanceRequested`.

```rust
fn cancel_advance(env: Env, worker: Address, employer: Address) -> Result<(), Error>;   // Requested -> Cancelled
fn reject_advance(env: Env, employer: Address, worker: Address) -> Result<(), Error>;   // Requested -> Rejected
```

```rust
fn approve_advance(env: Env, employer: Address, worker: Address) -> Result<Advance, Error>;
```
- `employer.require_auth()`; Advance en `Requested` (`NoPendingAdvance`).
- Verifica Employment existente (`EmploymentNotFound`) y activo (`EmploymentInactive`), y **revalida** el límite al momento de aprobar (pudo cambiar).
- `token.transfer(employer, worker, amount)`; `outstanding = amount`; `status = Active`; `approved_ledger = now`;
  `stats.advances_taken += 1`; `stats.total_advanced += amount`. Evento `AdvanceApproved`.

```rust
fn withdraw_emergency(env: Env, worker: Address, amount: i128) -> Result<i128, Error>;
```
- `worker.require_auth()`; `amount > 0` (`InvalidAmount`) y `amount <= Vault(worker)` (`InsufficientVault`).
- `token.transfer(contract, worker, amount)`; devuelve el saldo restante. Evento `EmergencyWithdrawn`.

```rust
fn get_history(env: Env, worker: Address, start: u32, limit: u32) -> Vec<PaymentRecord>;
```
Paginado por índice ascendente; `limit` se recorta a `MAX_HISTORY_PAGE`. Si `start >= count` o `limit == 0` devuelve vacío.

```rust
fn get_credit_profile(env: Env, worker: Address) -> CreditProfile;   // ver 04-credit-model.md
fn get_credit_limit(env: Env, worker: Address, employer: Address) -> i128;
fn get_employment(env: Env, employer: Address, worker: Address) -> Option<Employment>;
fn get_employers(env: Env, worker: Address) -> Vec<Address>;
fn get_advance(env: Env, employer: Address, worker: Address) -> Option<Advance>;
fn get_vault_balance(env: Env, worker: Address) -> i128;
fn get_ratio(env: Env, worker: Address) -> u32;
fn get_payment_count(env: Env, worker: Address) -> u32;
fn get_config(env: Env) -> Config;
fn token(env: Env) -> Address;
```

```rust
fn set_config(env: Env, config: Config) -> Result<(), Error>;          // admin; valida min<=default<=max<=10_000 y grace<=10_000
fn upgrade(env: Env, new_wasm_hash: BytesN<32>);                       // admin; env.deployer().update_current_contract(ContractExecutable::Wasm(new_wasm_hash))
```

## Eventos (`events.rs`, usar `#[contractevent]`)

| Evento | Topics (`#[topic]`) | Data |
|---|---|---|
| `EmploymentRegistered` | worker, employer | salary, period_ledgers |
| `SalaryDeposited` | worker, employer | gross, repaid, emergency, net, on_time, counted, index |
| `EmploymentAccepted` | worker, employer | — |
| `EmploymentDeclined` | worker, employer | — |
| `AdvanceRequested` | worker, employer | amount |
| `AdvanceApproved` | worker, employer | amount |
| `AdvanceRepaid` | worker, employer | amount (monto total del adelanto al quedar saldado) |
| `EmergencyWithdrawn` | worker | amount, remaining |
| `RatioUpdated` | worker | ratio_bps |

## Requisitos no funcionales

- Sin `unwrap()` sobre datos de usuario: errores tipados (solo se usa `unwrap()` al leer claves de instancia inicializadas en `__constructor`: `Admin`, `Token`, `Config`).
- `overflow-checks = true` en el perfil release (las multiplicaciones por bps usan `i128`).
- Funciones puras de cálculo (`credit.rs`) separadas para testearlas sin `Env` pesado.
- Tamaño del wasm razonable (perfil release con `opt-level = "z"`, `lto = true`).
