# DomesticPay — Contexto principal para el agente (copia de CLAUDE.md para Codex, Cursor y otros)

> Leé este archivo completo antes de tocar código. Es la fuente de verdad del proyecto.
> Los detalles están en `docs/context/` y las recetas de implementación en `.claude/skills/`.

## Misión (una línea)

**"Del trabajo informal al historial crediticio verificable."**
DomesticPay es un contrato Soroban en Stellar donde el empleador paga el sueldo de una trabajadora del hogar en USDC y,
en **una sola transacción**, el contrato: (1) descuenta el adelanto pendiente, (2) separa un % al fondo de emergencia
y (3) envía el neto a la trabajadora. Cada pago construye un historial on-chain que se convierte en un
**pasaporte crediticio portátil** (`get_credit_profile`) y habilita **adelantos de sueldo instantáneos y sin intereses**,
que se cobran solos en el próximo pago.

## Hackathon

- **Stellar Hacks: Full Orbit** (DoraHacks). Entregas: 14 dic 2026 16:00 UTC → **29 dic 2026 20:00 UTC (17:00 hora Argentina)**.
- Rúbrica: **Producto funcional 30 · Innovación 25 · Encaje de mercado 25 · Calidad de código 20**.
- Obligatorio: repo público con código e instrucciones para correrlo + deploy en **testnet** verificable por los jurados.
- **Solo cuenta el trabajo hecho durante la hackathon**: hacé commits chicos y frecuentes, el historial de git es evidencia.
- Detalle completo: `docs/context/01-hackathon.md`.

## Reglas de oro (no negociables)

1. **100% on-chain, cero simulaciones.** Toda la lógica financiera (split, repago, límites, score) vive en el contrato.
   El frontend nunca calcula el resultado de un pago: lo lee del contrato o de sus eventos.
2. **Atomicidad.** `deposit_salary` hace repago + fondo de emergencia + neto en la misma invocación. Si algo falla, todo revierte.
3. **Invariante contable:** `gross == repaid + emergency + net` en cada pago. Testealo siempre.
4. **Matemática entera.** Porcentajes en puntos básicos (bps, 10_000 = 100%). Montos en `i128` con 7 decimales (1 USDC = 10_000_000).
   Redondeo: el fondo de emergencia se redondea hacia abajo; el neto absorbe el resto.
5. **Auth explícita.** Cada función que mueve fondos o cambia estado llama `require_auth()` sobre la dirección correcta
   (ver tabla en `docs/context/03-contract-spec.md`).
6. **El token es fijo** (se pasa en el constructor). Nunca aceptes la dirección del token como parámetro de una función.
7. **No inventes direcciones, hashes ni versiones.** Si necesitás un valor de testnet (wasm hash de smart account, verifier, etc.),
   buscalo en la documentación oficial o pedíselo al humano. Ver `docs/context/08-stack-and-versions.md`.
8. **Código y README en inglés; interfaz de usuario en español** (mercado objetivo: LATAM). Comentarios en inglés.
9. **Tests antes de deploy.** `cargo test` en verde es condición para desplegar una nueva versión.
10. **Commits frecuentes** con mensajes convencionales (`feat(contract): ...`, `test: ...`, `feat(web): ...`).

## Estructura objetivo del repo

```
domesticpay/
├── contracts/
│   └── domesticpay/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs          # #[contract] + #[contractimpl], funciones públicas
│           ├── types.rs        # contracttype structs/enums, DataKey
│           ├── errors.rs       # #[contracterror]
│           ├── events.rs       # #[contractevent]
│           ├── storage.rs      # helpers get/set + extend_ttl
│           ├── credit.rs       # credit limit + score (funciones puras, testeables)
│           └── test/           # tests por funcionalidad
├── web/                        # Next.js (App Router) + TS + Tailwind
│   ├── app/                    # /, /employer, /worker, /passport/[address], /api/send
│   ├── lib/                    # clientes de contrato, wallets, passkeys
│   └── packages/domesticpay/   # bindings TS generados por stellar CLI (no editar a mano)
├── scripts/                    # deploy.sh, seed-demo.sh, bindings.sh
├── docs/                       # arquitectura, decisiones, demo
├── Cargo.toml                  # workspace
└── README.md                   # en inglés, orientado a jurados
```

## Comandos frecuentes

```bash
# Contrato
rustup target add wasm32v1-none
stellar contract build                       # -> target/wasm32v1-none/release/domesticpay.wasm
cargo test                                   # tests unitarios con SAC de prueba
./scripts/deploy.sh                          # deploy a testnet + alias "domesticpay"
./scripts/bindings.sh                        # regenera web/packages/domesticpay

# Web
cd web && bun install && bun run dev
```

## Mapa de contexto (leer según la tarea)

| Archivo | Cuándo leerlo |
|---|---|
| `docs/context/00-brief.md` | Siempre al empezar. Producto, usuarios, diferenciador, pitch. |
| `docs/context/01-hackathon.md` | Antes de priorizar o al preparar la entrega. |
| `docs/context/02-architecture.md` | Antes de diseñar componentes o flujos. |
| `docs/context/03-contract-spec.md` | **Antes de escribir cualquier línea del contrato.** Especificación normativa. |
| `docs/context/04-credit-model.md` | Al implementar límite de crédito, score o el pasaporte. |
| `docs/context/05-frontend-spec.md` | Al construir la web. |
| `docs/context/06-execution-plan.md` | Para saber qué toca hoy. |
| `docs/context/07-demo-script.md` | Al preparar seed de datos y el video. |
| `docs/context/08-stack-and-versions.md` | Al instalar dependencias o configurar redes. |
| `docs/context/09-decisions.md` | Decisiones tomadas (ADR) y preguntas abiertas para el humano. |
| `docs/context/10-design.md` | **Antes de tocar UI.** Dirección visual, marca, dónde va el 3D, UX y límites de peso. |

## Skills disponibles (`.claude/skills/`)

| Skill | Para qué |
|---|---|
| `soroban-domesticpay-contract` | Implementar el contrato: patrones, storage, eventos, código de referencia de `deposit_salary`. |
| `soroban-testing` | Tests con SAC de prueba, manipulación de ledger, auth, snapshots. |
| `stellar-testnet-deploy` | Identidades, USDC de testnet, deploy, invocaciones, bindings TS, scripts. |
| `passkey-smart-accounts` | Login de la trabajadora con passkey (Smart Account Kit + OpenZeppelin Relayer). |
| `domesticpay-frontend` | Next.js, wallets del empleador, llamadas al contrato, pantallas. |
| `hackathon-submission` | README para jurados, video, checklist de DoraHacks, autoevaluación con la rúbrica. |

Complemento recomendado: las skills oficiales de Stellar (`stellar/stellar-dev-skill`).
En Claude Code: `/plugin marketplace add stellar/stellar-dev-skill` y luego `/plugin install stellar-dev@stellar-dev`.

## Definición de "terminado" para cualquier tarea

- Compila sin warnings relevantes (`cargo clippy` limpio en el contrato).
- Tests nuevos o actualizados y en verde.
- Si cambió la interfaz del contrato: redeploy en testnet + bindings regenerados + `docs/context/03-contract-spec.md` actualizado.
- Si tomaste una decisión de diseño no trivial: agregala a `docs/context/09-decisions.md`.
- Commit con mensaje claro.

## Cuándo parar y preguntar al humano

- Cualquier cambio a la fórmula del score o del límite de crédito que no esté en `04-credit-model.md`.
- Necesitás claves, API keys (relayer) o fondos.
- Una dependencia no se comporta como dice la doc y el workaround cambia la arquitectura.
- Algo de la sección "Preguntas abiertas" de `09-decisions.md` bloquea el avance.

## Coordinación entre agentes (falange)

- Tareas por rol en `TAREAS.md` (`- [ ] [rol] tarea`); al terminar una, marcala `[x]`.
- Decisiones ya tomadas en `.falange/decisiones.md`: leelas y no las vuelvas a discutir.
- La carpeta `.claude/skills/` del kit no está en el repo: usá `docs/context/` como fuente de verdad.
