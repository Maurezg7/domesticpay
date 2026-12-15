# Decisiones

No las vuelvas a discutir salvo que el usuario lo pida.

- 2026-12-15 01:33 — La carpeta .claude/skills/ del kit (con la implementacion de referencia) NO esta en el repo: la fuente de verdad es AGENTS.md + docs/context/. No la busquen ni la inventen.
- 2026-12-15 01:33 — Orden del plan: credit.rs (dia 4 del plan original) va ANTES que los adelantos, porque request_advance necesita credit_limit.
- 2026-12-15 01:33 — Stellar CLI no esta instalado: tests nativos con cargo test; el build a wasm se verifica con cargo build --release --target wasm32v1-none. Deploy a testnet queda para la fase 2.
