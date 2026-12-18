# 01 — Hackathon: Stellar Hacks: Full Orbit

> Verificá siempre los datos finales en la página oficial: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail

## Datos clave

| Item | Valor |
|---|---|
| Organiza | Stellar Development Foundation vía DoraHacks |
| Formato | Virtual |
| Premios | USD 10.000 pagados en XLM, se reparten entre los 10 mejores proyectos |
| Pre-registro | 10 dic 2026 16:00 UTC |
| Apertura de entregas | 14 dic 2026 16:00 UTC |
| **Cierre** | **29 dic 2026 20:00 UTC = 17:00 hora Argentina** (no dejarlo para la última hora) |
| Temática | Libre: "construí lo que quieras con lo que Stellar lanzó en 2026" |

## Requisitos de entrega

- **Repositorio público** con el código fuente e **instrucciones para correrlo**.
- **Deploy en testnet o mainnet que los jurados puedan verificar** → publicar contract ID, links a stellar.expert y hashes de transacciones de la demo.
- **Solo se evalúa trabajo hecho durante la hackathon** → el historial de git tiene que mostrar el desarrollo desde el 14/12.
  No importar código de proyectos previos sin declararlo.
- Página BUIDL en DoraHacks con descripción, links y (recomendado) **video demo**.

## Rúbrica y cómo atacarla

| Criterio | Pts | Qué le muestra DomesticPay al jurado |
|---|---|---|
| **Producto funcional** (Working Product) | 30 | `deposit_salary` hace repago + split + neto en una sola tx SEP-41 con USDC de testnet. Link a la tx en stellar.expert donde se ven las 2–3 transferencias. Cero simulaciones. Web usable de punta a punta. |
| **Innovación** | 25 | Trabajadora con **smart account y passkey** (sin seed phrase, sin XLM para fees vía relayer). Adelanto auto-liquidable por diseño del contrato. |
| **Encaje de mercado** (Market Fit) | 25 | Datos OIT del problema. **Pasaporte crediticio** público (`get_credit_profile`) que una microfinanciera puede consumir. Soporte multi-empleador (realidad del sector). UI en inglés para los jurados (ADR-019). |
| **Calidad de código** | 20 | Contrato modular, errores tipados, eventos, tests con cobertura de invariantes y casos borde, CI con `cargo test` + `clippy`, README claro, decisiones documentadas. |

## Novedades de Stellar 2026 que conviene mencionar (si se usan de verdad)

- Smart accounts de OpenZeppelin + Smart Account Kit (passkeys) y OpenZeppelin Relayer / Channels (sponsoreo de fees, reemplaza a Launchtube).
- Skills oficiales para agentes (skills.stellar.org) — mencionar en el README que el proyecto se construyó con ellas.
- Protocolos recientes (testnet en Protocol 30 desde el 3/11/2026; mainnet en Protocol 29). No afirmar que usamos una feature
  de protocolo que no usamos.

## Checklist de entrega (resumen; el detalle está en la skill `hackathon-submission`)

- [x] Repo público, licencia (MIT o Apache-2.0), README en inglés.
- [x] Contract ID de testnet + link a stellar.expert.
- [x] 3+ hashes de transacciones reales de la demo (pago con split, adelanto, pago con repago automático). Ver tabla en el README.
- [x] Web desplegada (Vercel) con URL pública: https://domesticpay.vercel.app
- [ ] Video de 2–3 minutos (grabado, 2:15; falta subirlo a YouTube y enlazarlo).
- [ ] BUIDL en DoraHacks completo, enviado antes del 29/12 17:00 ART. Textos listos en `docs/submission/DORAHACKS.md`.
