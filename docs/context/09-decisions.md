# 09 — Registro de decisiones (ADR) y preguntas abiertas

Formato: cada decisión tiene contexto, decisión y consecuencia. Agregar nuevas al final con el siguiente número.

## ADR-001 — Quién fondea el adelanto: el empleador
- **Contexto:** el adelanto necesita liquidez. Opciones: empleador, pool de liquidez de terceros, el propio contrato.
- **Decisión:** en el MVP lo fondea el **empleador** que lo aprueba (`approve_advance` transfiere de su cuenta a la trabajadora).
- **Consecuencia:** cero riesgo de crédito para terceros, flujo simple y realista (el "adelanto de sueldo" ya existe informalmente).
  Pool de terceros queda en el roadmap.

## ADR-002 — Repago por compensación (net-off)
- **Contexto:** al cobrar el adelanto en `deposit_salary`, el monto repagado vuelve al prestamista, que es el mismo empleador.
- **Decisión:** no se transfiere `repaid`; el empleador simplemente transfiere `emergency + net`. El `PaymentRecord` y el evento
  registran `gross`, `repaid`, `emergency` y `net` para trazabilidad.
- **Consecuencia:** menos transferencias y fees. Si en el futuro el prestamista es un tercero, se agregará una transferencia
  `employer -> lender` por `repaid` (el `Advance` tendría un campo `lender`).

## ADR-003 — Multi-empleador desde el día 1
- **Contexto:** muchas trabajadoras del hogar trabajan para varias familias.
- **Decisión:** `Employment` y `Advance` se indexan por `(employer, worker)`. El score agrega todas las relaciones (`WorkerStats`).
- **Consecuencia:** más storage, pero es un argumento fuerte de encaje de mercado.

## ADR-004 — Tiempo en ledgers, períodos configurables
- **Contexto:** el PDF pide "antigüedad acumulada por ledger". La demo no puede esperar meses.
- **Decisión:** cada relación define `period_ledgers`. Puntualidad = pagar antes de `último pago + período + gracia`.
  El score usa cantidad de pagos para antigüedad; `tenure_ledgers` se expone crudo.
- **Consecuencia:** la demo usa períodos de ~2 minutos con ledgers reales, sin manipular nada.

## ADR-005 — Ahorro forzoso con mínimo
- **Decisión:** ratio entre 5% y 30% (default 10%), elegido por la trabajadora. El mínimo hace que el ahorro sea "forzoso"
  pero la trabajadora puede retirar su fondo cuando quiera (es su dinero) con `withdraw_emergency`.
- **Consecuencia:** el retiro baja el componente S del score (peso bajo, 10%), sin castigos severos.

## ADR-006 — El contrato solo custodia el fondo de emergencia
- **Decisión:** el neto va directo a la trabajadora; el adelanto va directo del empleador a la trabajadora. El único saldo
  en el contrato es la suma de los vaults.
- **Consecuencia:** superficie de riesgo mínima; invariante testeable: `balance(contrato) == Σ vault`.

## ADR-007 — No se puede terminar una relación con deuda pendiente
- **Decisión:** `end_employment` falla si hay un adelanto `Active` con saldo.
- **Consecuencia:** protege al empleador; en la UI se explica. Alternativa futura: saldar desde el fondo de emergencia con consentimiento de la trabajadora.

## ADR-008 — Privacidad: montos públicos en el MVP
- **Contexto:** todo lo on-chain es público. MeritPay resuelve privacidad con ZK.
- **Decisión:** MVP sin privacidad de montos; se declara como limitación en el README y se propone ZK/hash commitments en el roadmap.
- **Consecuencia:** honestidad con el jurado; no prometer lo que no está.

## ADR-009 — Next.js en vez de Vite
- **Decisión:** Next.js por la necesidad de una ruta servidor (`/api/send`) que oculte la API key del relayer.

## ADR-010 — Token de la demo: USDC real de testnet con montos escalados
- **Contexto:** "cero simulaciones" pide USDC real de testnet, pero el faucet de Circle da ~10–20 USDC por pedido con límite de frecuencia.
- **Decisión:** la demo pública usa **USDC de testnet** y sueldos escalados (8 y 4 USDC). El contrato es agnóstico al token
  (se pasa en el constructor), así que el mismo wasm sirve en mainnet con USDC real.
- **Plan B:** si el faucet bloquea, desplegar una segunda instancia con un asset propio `TUSDC` (SAC, 100% on-chain) para ensayos,
  dejando claro en el README cuál es cuál. Nunca presentar `TUSDC` como USDC.

## ADR-011 — `upgrade` con `update_current_contract` y firma sin `Result` (provisorio: pendiente de confirmación del humano)
- **Contexto:** `soroban-sdk` 29 depreca `update_current_contract_wasm` en favor de `env.deployer().update_current_contract(ContractExecutable::Wasm(hash))`. Además, `03-contract-spec.md` define `upgrade(env, new_wasm_hash: BytesN<32>)` sin `Result`.
- **Decisión:** implementar `upgrade` con `update_current_contract(ContractExecutable::Wasm(new_wasm_hash))` manteniendo la firma sin `Result`. La lectura de `Admin` usa `.unwrap()` porque `__constructor` lo inicializa siempre.
- **Consecuencia:** compilación limpia sin warnings de deprecación en SDK 29. Queda pendiente evaluar si cambiar la firma a `Result<(), Error>` o usar `panic_with_error!` para eliminar incluso ese `unwrap()` interno.

## ADR-012 — Valores iniciales en `CreditProfile` sin pagos ni adelantos (provisorio: pendiente de confirmación del humano)
- **Contexto:** `04-credit-model.md` no especificaba qué exponer en `CreditProfile.tenure_ledgers` cuando `first_ledger == 0` ni en `CreditProfile.repayment_bps` cuando `advances_taken == 0`.
- **Decisión:** si `first_ledger == 0`, `tenure_ledgers` se expone como `0` (en lugar de `now - 0`); si `advances_taken == 0`, `repayment_bps` expone el valor neutro del score (`6_000`).
- **Consecuencia:** una trabajadora nueva recibe `score = 150`, `tier = "NEW"` y `tenure_ledgers = 0`. Los verificadores externos deben leer `repayment_bps == 6_000` junto con `advances_taken == 0` como historial neutro sin adelantos previos.

## ADR-013 — Estrategia de TTL: 30d/60d en persistent y extensión de instance en toda función pública
- **Contexto:** la spec exigía extender el TTL en escrituras persistentes sin fijar umbrales ni política para `instance()`.
- **Decisión:** en `storage.rs` se fijó `TTL_THRESHOLD = 30 días` (`518_400` ledgers) y `TTL_EXTEND_TO = 60 días` (`1_036_800` ledgers) a `17_280` ledgers/día. Toda escritura persistente llama a `extend_ttl`, y todas las funciones públicas (incluidos getters) llaman a `extend_instance`.
- **Consecuencia:** el estado global (`Admin`, `Token`, `Config`) permanece vivo incluso bajo tráfico de solo lectura (por ejemplo consultas al pasaporte crediticio).

## ADR-014 — Validaciones y aritmética defensiva en `deposit_salary`, `approve_advance` y `withdraw_emergency`
- **Contexto:** durante la implementación aparecieron bordes de overflow y validación de estados no detallados en la spec inicial.
- **Decisión:**
  - En `deposit_salary`, el cálculo de `grace` y `on_time` promueve los ledgers a `u64` para evitar overflow en `u32`, y el cálculo de `emergency` usa `checked_mul` devolviendo `Error::InvalidAmount`.
  - `approve_advance` verifica explícitamente que `Employment` exista y siga activo (`EmploymentNotFound` / `EmploymentInactive`) antes de revalidar el límite.
  - `withdraw_emergency` separa `amount <= 0` (`Error::InvalidAmount`) de `amount > vault` (`Error::InsufficientVault`), y `end_employment` es idempotente si el empleo ya estaba inactivo (salvo deuda activa).
  - `AdvanceRepaid` publica `amount: adv.amount` (el monto total del adelanto) en el pago que deja `outstanding == 0`.
- **Consecuencia:** errores más precisos para el frontend y protección ante montos o períodos extremos sin panics inesperados.

## ADR-015 — `credit.rs` puro sin storage y adelantado en el orden de implementación
- **Contexto:** `request_advance` y `approve_advance` dependen de `advance_limit`, y `04-credit-model.md` exige funciones puras testeables sin `Env` pesado.
- **Decisión:** `credit.rs` se implementó antes que el módulo de adelantos (invirtiendo los días 3 y 4 del plan), recibiendo structs puros (`Employment`, `Advance`, `ScoreInput`) y devolviendo valores o `ScoreResult` con `Tier` tipado.
- **Consecuencia:** la lógica de límite y score se verifica mediante tests de tabla aislados, mientras `lib.rs` solo adapta storage y eventos.

---

## ADR-016 — La trabajadora acepta cada relación laboral (16 dic 2026, aprobado por el humano)

`register_employment` crea una oferta (`accepted = false`, lista `PendingEmployers`, máx. 10). Solo con
`accept_employment` (firma de la trabajadora) la relación se puede pagar, pedir adelantos y suma al pasaporte.
Motivo: sin esto cualquier cuenta podía registrarse como empleador y pagarle montos mínimos tarde para bajarle la
puntualidad, y hacer crecer la lista que `get_credit_profile` recorre. Costo: un paso más en el alta (la trabajadora
acepta desde su app). Riesgo residual: alguien puede llenar las 10 ofertas pendientes; ella las rechaza.

## ADR-017 — Score v2: un pago contado por período y antigüedad en tiempo (16 dic 2026, aprobado por el humano)

Solo suma al historial un pago por período (se admite pagar hasta `grace` antes); los pagos extra mueven el dinero
pero quedan `counted = false`. Hay un período mínimo configurable (`Config.min_period_ledgers`, 1 día por defecto).
La antigüedad se mide en tiempo desde el primer pago contado (completa a los 180 días). `MODEL_VERSION = 2`.
Motivo: con v1, dos cuentas propias podían pagarse N veces seguidas y llegar a nivel A en minutos.
En testnet el admin bajó `min_period_ledgers` a 120 (~10 min) para que los jurados puedan probar varios períodos;
es visible con `get_config`. Contrato nuevo (v2): `CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY`;
el v1 (`CCPA5MLQNM6HJXXVTMUZPWHEBRBS53GEPDVG6V7KEDNVOL2PYP7QKYAM`) queda sin uso porque el formato de
`Employment` cambió y no se puede migrar con `upgrade`.

## ADR-018 — Admin con `upgrade` solo en testnet

`upgrade` permite reemplazar el código y, con eso, mover el fondo de emergencia custodiado. Es aceptable en testnet;
antes de mainnet el admin debe ser multisig o hay que quitar `upgrade`.

## ADR-019 — Interfaz en inglés (17 dic 2026, aprobado por el humano)

La hackathon (DoraHacks, Stellar Hacks: Full Orbit) es internacional y los jurados leen en inglés, así que toda la UI
pasa a inglés: textos, errores del contrato, metadatos, `lang="en"` y fechas `en-US`. Reemplaza la regla "UI en español".
El foco de mercado sigue siendo LATAM: un selector ES puede volver más adelante, extrayendo los textos a diccionarios.
Los rellenos 3D de las pantallas de la app (`components/app-stage.tsx`) son ilustraciones sin montos; el anillo del
pasaporte (`components/score-orbit.tsx`) usa solo los pilares leídos de `get_credit_profile`.

## ADR-020 — Passkeys para la trabajadora: Smart Account Kit + relay propio a OpenZeppelin Channels (18 dic 2026, pedido por el humano)

- **Contexto:** la trabajadora usa solo el celular; Freighter exige extensión, frase semilla, XLM y trustline de USDC.
- **Decisión:**
  - Cuenta inteligente de OpenZeppelin (`stellar-accounts` v0.8.0, wasm `c514d35e…`) creada con `smart-account-kit` 0.11.1, con la passkey como único firmante (verificador WebAuthn `CC7EKIHQ…`).
  - Los valores de testnet salen de los documentos de despliegue del repo `stellar/smart-account-kit` y se verificaron on-chain con `stellar contract fetch`: los hashes coinciden.
  - Las firmas viajan a `/api/send`, que reenvía `{ func, auth }` a OpenZeppelin Channels; el relayer paga la comisión.
  - La ruta es fail-closed:
    - Patrocina solo las 6 funciones de trabajadora del contrato, con `worker` = la cuenta que firma.
    - Esa cuenta debe correr el wasm fijado.
    - Patrocina también el deploy de cuentas nuevas: wasm fijado, un firmante WebAuthn, sin políticas y con el deployer compartido del kit.
    - Antes de enviar, simula con la firma.
    - Tope de 1 XLM de fee de recursos por transacción; una llamada de trabajadora costaba ~0.24 XLM.
    - Límite por IP y rechazo de otros orígenes.
  - La API key sale de `RELAYER_API_KEY`. En testnet, si no está, el servidor pide una al endpoint público `/gen`, como hace el proxy de referencia del kit.
- **Consecuencia:**
  - **Sin comisiones:** la trabajadora no tiene frase semilla, no necesita XLM ni trustline (las cuentas `C…` guardan USDC directo) y no paga fees.
  - **Contrato sin cambios:** `require_auth` sobre una dirección `C…` ejecuta el `__check_auth` de la cuenta.
  - **Dos SDK:** el kit usa `@stellar/stellar-sdk` 17 y los bindings la 16; cada llamada se rearma con la 17 desde la spec de los bindings.
  - **Stub de empaquetado:** el adaptador opcional de Stellar Wallets Kit del kit importa todas las billeteras (MetaMask pide un paquete npm que no usamos). `next.config.ts` redirige `@creit-tech/stellar-wallets-kit/modules/utils` a un stub vacío.
  - **Limitación de dispositivo nuevo:** entrar desde otro dispositivo exige que el indexador público (Mercury) informe el nacimiento de la cuenta. El 18 dic respondía `missing_birth` para cuentas nuevas, y el kit rechaza esa conexión a propósito. En el mismo navegador funciona.
  - **Freighter sigue disponible** como alternativa (y para la demo existente).

## Preguntas abiertas para el humano

1. **Nombre del repo y cuenta de GitHub** donde se publica (público desde el día 1).
2. **Equipo:** ¿solo o con más gente? (afecta el reparto del plan).
3. ~~API key del relayer~~ Resuelto en ADR-020: en testnet el servidor la pide sola a `/gen`. Cargar `RELAYER_API_KEY` en Vercel es opcional (más estable).
4. **Dominio / nombre en Vercel.**
5. ¿El video se graba con locución en español con subtítulos en inglés, o directamente en inglés?
6. ¿Querés que el pasaporte incluya un campo `attestation_hash` (hash del perfil) para que terceros lo citen? (P2)
