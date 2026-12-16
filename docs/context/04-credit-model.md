# 04 — Modelo de crédito: límite de adelanto y score

> Todo se calcula **en el contrato** con aritmética entera (bps). Implementar en `credit.rs` como funciones puras
> que reciben structs y devuelven números, y testearlas aparte. Cambiar estas fórmulas requiere aprobación del humano.

## 1. Límite de adelanto (`get_credit_limit(worker, employer)`)

Se calcula **por relación laboral** (el adelanto lo fondea y lo cobra ese empleador).

```
si employment no existe, !active o !accepted -> 0
si employment.deposits < 2                   -> 0   (historial insuficiente)

avg_recent = promedio entero de employment.recent (últimos ≤3 gross)

factor_bps =
  deposits == 2        -> 2_500   (25%)
  deposits in 3..=5    -> 4_000   (40%)
  deposits >= 6        -> 5_000   (50%)

punctuality_bps = on_time_deposits * 10_000 / deposits
si punctuality_bps < 8_000 -> factor_bps = factor_bps / 2

outstanding = advance.outstanding si status == Active, si no 0
limit = max(0, avg_recent * factor_bps / 10_000 - outstanding)
```

Por qué así:
- El tope de 50% del sueldo promedio garantiza que **el próximo pago cubre el adelanto completo** → repago automático sin default.
- La antigüedad (cantidad de pagos) y la puntualidad del empleador escalan el límite: es "crédito por historial on-chain".
- Como hay un solo adelanto abierto por relación, `outstanding` normalmente es 0 al pedir; se deja la resta por robustez.

## 2. Score crediticio (`get_credit_profile(worker)`)

Agrega **todas** las relaciones laborales **aceptadas** por la trabajadora (multi-empleador).

**Qué pago cuenta (modelo v2).** Solo suma al historial (`deposits`, `on_time_deposits`, `total_gross`,
`recent`, `first_ledger`) **un pago por período**: el primero, o uno hecho cuando
`now + grace >= last_deposit_ledger + period_ledgers` (se admite pagar hasta `grace` antes). Los pagos
extra del mismo período mueven el dinero igual (repago, fondo, neto) pero quedan con `counted = false`.
`period_ledgers >= Config.min_period_ledgers` (1 día por defecto).

Componentes, cada uno en bps (0..=10_000):

| Componente | Peso | Fórmula |
|---|---|---|
| **P** Puntualidad | 40% | `on_time_deposits * 10_000 / total_deposits` (0 si no hay pagos) |
| **T** Antigüedad | 25% | `min(tenure_ledgers, 180 días) * 10_000 / 180 días` (tiempo desde el primer pago contado; 180 días = 3_110_400 ledgers) |
| **R** Repago | 25% | `advances_taken == 0 ? 6_000 : advances_repaid * 10_000 / advances_taken` |
| **S** Ahorro | 10% | `min(vault_balance * 10_000 / avg_income, 10_000)` (0 si avg_income == 0) |

```
score = (P*40 + T*25 + R*25 + S*10) / 1_000        // rango 0..=1000
```

Notas:
- **R neutro = 6.000** si nunca pidió adelantos: no se castiga ni se premia no endeudarse.
- Un adelanto activo baja R temporalmente (taken > repaid) hasta que el próximo pago lo salda. Es intencional y fácil de explicar.
- **S** premia tener colchón equivalente a un sueldo; retirar el fondo en una emergencia baja poco el score (peso 10%).
- `T` usa **tiempo** (modelo v2, 16 dic 2026): con la versión anterior (cantidad de pagos) dos cuentas propias podían
  pagarse N veces seguidas y llegar a nivel A en minutos. El tiempo no se puede acelerar.

Tier:
```
total_deposits < 2   -> "NEW"
score >= 800         -> "A"
score >= 650         -> "B"
score >= 500         -> "C"
otro                 -> "D"
```

`version = 2` (v1 medía la antigüedad en cantidad de pagos). Si se cambia la fórmula, subir la versión (los verificadores externos la leen).

## 3. Ejemplos para tests (valores esperados)

Supuestos: USDC con 7 decimales, sueldo 300 USDC = `3_000_000_000`, ratio 10%, pago **quincenal**
(la antigüedad es 15 días por pago, leída al cierre del último período).

**Caso A — 2 pagos puntuales, sin adelantos, vault = 60 USDC**
- P = 10_000, T = 30 días/180 = 1_666, R = 6_000, S = 600_000_000*10_000/3_000_000_000 = 2_000
- score = (400_000 + 41_650 + 150_000 + 20_000)/1_000 = 611 → tier "C"
- límite: avg 300 USDC × 25% = 75 USDC = `750_000_000`

**Caso B — 6 pagos puntuales, 1 adelanto pedido y repagado, vault = 180 USDC**
- P = 10_000, T = 90 días/180 = 5_000, R = 10_000, S = 6_000
- score = (400_000 + 125_000 + 250_000 + 60_000)/1_000 = 835 → "A"
- límite: 50% de 300 = 150 USDC

**Caso C — 4 pagos, 2 tarde**
- punctuality = 5_000 < 8_000 → factor 4_000/2 = 2_000 → límite 60 USDC
- Con vault = 120 USDC y sin adelantos: P = 5_000, T = 60 días/180 = 3_333, R = 6_000, S = 4_000
- score = (200_000 + 83_325 + 150_000 + 40_000)/1_000 = 473 → "D"

Usá estos casos como tests de tabla en `credit.rs`.

## 4. Cómo lo consume un tercero

Cualquier contrato o app puede llamar `get_credit_profile(worker)` (lectura, sin auth). Ejemplos:
- Una microfinanciera simula la llamada vía RPC y usa `score`, `tier`, `tenure_ledgers` y `punctuality_bps` para preaprobar un crédito.
- Otro contrato Soroban puede hacer una llamada cross-contract y condicionar un préstamo a `tier in {A,B}`.

Esto es lo que se vende en el pitch como **"pasaporte financiero portátil"**.
