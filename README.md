# Kit de contexto para la AI: DomesticPay (Stellar Hacks: Full Orbit)

Este kit se copia en la **raíz del repo vacío** del proyecto. Le da a tu agente de código (Claude Code, Cursor, Codex, etc.)
todo lo que necesita para construir DomesticPay sin que tengas que reexplicar el proyecto en cada sesión.

## Contenido

```
CLAUDE.md                     # contexto principal (Claude Code lo lee automáticamente)
AGENTS.md                     # el mismo contexto para Codex / Cursor / otros agentes
docs/context/
  00-brief.md                 # producto, problema (datos OIT), usuarios, diferenciador
  01-hackathon.md             # fechas, reglas, rúbrica y cómo atacarla
  02-architecture.md          # componentes y flujos (mermaid)
  03-contract-spec.md         # especificación NORMATIVA del contrato (tipos, funciones, auth, errores, eventos)
  04-credit-model.md          # fórmulas de límite de adelanto y score, con casos de test
  05-frontend-spec.md         # pantallas, rutas, variables de entorno
  06-execution-plan.md        # plan día a día del 15 al 29 de diciembre
  07-demo-script.md           # datos de demo y guion del video
  08-stack-and-versions.md    # versiones verificadas, red, USDC de testnet
  09-decisions.md             # decisiones (ADR) y preguntas abiertas
.claude/skills/
  soroban-domesticpay-contract/   # cómo implementar el contrato + implementación de referencia verificada (reference/)
  soroban-testing/                # patrones de tests
  stellar-testnet-deploy/         # CLI, USDC, deploy, bindings + scripts (deploy, bindings, seed-demo)
  passkey-smart-accounts/         # passkeys con Smart Account Kit + OpenZeppelin Relayer
  domesticpay-frontend/           # Next.js, Wallets Kit, bindings, pantallas
  hackathon-submission/           # README para jurados, video, checklist de DoraHacks
```

## Cómo usarlo

1. Creá el repo público y descomprimí este kit en la raíz.
2. **Claude Code:** abrí el repo y empezá con: *"Leé CLAUDE.md y docs/context/06-execution-plan.md. Arrancá el día 1."*
   Las skills de `.claude/skills/` se cargan solas cuando la tarea coincide con su descripción.
   Recomendado además: `/plugin marketplace add stellar/stellar-dev-skill` y `/plugin install stellar-dev@stellar-dev` (skills oficiales de Stellar).
3. **Cursor:** mové o copiá `.claude/skills/*/SKILL.md` a `.cursor/rules/` (o referencialos desde `AGENTS.md`).
4. **Codex / otros:** `AGENTS.md` en la raíz; las skills se pueden copiar a `~/.agents/skills/`.
5. Respondé las **preguntas abiertas** de `docs/context/09-decisions.md` (repo, equipo, API key del relayer).
6. Borrá este `README.md` del kit cuando el agente genere el README real del proyecto (en inglés, para jurados).

## Notas

- Lo que dicen las docs sobre versiones y direcciones se verificó el 15/12/2026. Stellar cambia rápido: el contexto le indica
  al agente confirmar versiones antes de instalar.
- La implementación de referencia del contrato compila y pasa 10 tests con soroban-sdk 29.0.1 (tests nativos; el build a wasm
  se confirma en tu máquina con `stellar contract build`).
- Regla de la hackathon: solo cuenta lo construido durante el evento. Hacé commits frecuentes y declarás en el BUIDL que usaste este kit
  y la implementación de referencia como punto de partida.
