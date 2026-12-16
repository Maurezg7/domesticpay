# Decisiones

No las vuelvas a discutir salvo que el usuario lo pida.

- 2026-12-15 01:33 — La carpeta .claude/skills/ del kit (con la implementacion de referencia) NO esta en el repo: la fuente de verdad es AGENTS.md + docs/context/. No la busquen ni la inventen.
- 2026-12-15 01:33 — Orden del plan: credit.rs (dia 4 del plan original) va ANTES que los adelantos, porque request_advance necesita credit_limit.
- 2026-12-15 01:33 — pnpm instalado (Homebrew). Stellar CLI 30.1.0 instalado el 16 dic en ~/.local/bin desde la release oficial (lo de Homebrew no estaba). Build a wasm: `stellar contract build`. Deploy a testnet queda para la fase 2.
- 2026-12-15 01:48 — Repo publico: https://github.com/Maurezg7/domesticpay (pregunta abierta 1 de 09-decisions respondida). Cada commit verificado se pushea a main.
- 2026-12-16 13:05 — El faucet de Circle ya no lista Stellar. USDC de testnet (emisor GBBD47IF...LFLA5) se consigue en el DEX de testnet: trustline + 'stellar tx new path-payment-strict-receive --send-asset native ... --dest-asset USDC:<emisor>'. Probado con admin: 100 USDC por ~43 XLM. El plan B TUSDC (ADR-010) no hace falta.
- 2026-12-16 13:24 — La web usa bun (no pnpm) como gestor de paquetes y runner: bun install, bun run dev/build/lint, workspaces de bun para web/packages/domesticpay. Logo: brand/ (icon.svg, mark.svg, webp/png/ico livianos); en la web: app/icon.svg, app/favicon.ico, app/apple-icon.png, public/brand/. Colores: tinta #0F1B2D, coral #E8715A, hueso #FAF7F2.
