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

---

## Preguntas abiertas para el humano

1. **Nombre del repo y cuenta de GitHub** donde se publica (público desde el día 1).
2. **Equipo:** ¿solo o con más gente? (afecta el reparto del plan).
3. **API key del relayer** de OpenZeppelin Channels testnet: generarla y cargarla en Vercel (`RELAYER_API_KEY`).
4. **Dominio / nombre en Vercel.**
5. ¿El video se graba con locución en español con subtítulos en inglés, o directamente en inglés?
6. ¿Querés que el pasaporte incluya un campo `attestation_hash` (hash del perfil) para que terceros lo citen? (P2)
