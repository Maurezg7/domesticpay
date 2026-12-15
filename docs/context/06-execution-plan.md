# 06 — Plan de ejecución (15 → 29 de diciembre de 2026)

> Quedan ~14 días. El PDF original estimaba 15–20: recortamos priorizando lo que suma puntos en la rúbrica.
> Regla: **al final de cada día, `main` compila, los tests pasan y lo desplegado en testnet funciona.**
> Prioridades: **P0** = sin esto no hay entrega · **P1** = suma muchos puntos · **P2** = si sobra tiempo.

## Hitos

| Hito | Fecha límite | Criterio de salida |
|---|---|---|
| H1 Contrato núcleo | 18 dic | `deposit_salary` con split + repago, tests de invariantes en verde |
| H2 Contrato completo en testnet | 20 dic | Todas las funciones, deploy con USDC de testnet, bindings generados |
| H3 Web con wallets clásicas | 22 dic | Empleador paga y la trabajadora (Freighter provisoriamente) pide adelanto de punta a punta |
| H4 Passkeys | 24 dic | La trabajadora entra con passkey y pide adelanto sin XLM (relayer) |
| H5 Pasaporte + demo | 26 dic | `/passport` público, script de seed, datos de demo creíbles en testnet |
| H6 Entrega | 28 dic | README, video, BUIDL en DoraHacks listo; el 29 solo para emergencias |

## Día a día

| Día | Fecha | Tareas | Prioridad |
|---|---|---|---|
| 1 | Mar 15 | Repo público + licencia + workspace Cargo + `stellar contract init`. `types.rs`, `errors.rs`, `events.rs`, `storage.rs`. Constructor. CI (GitHub Actions: build + test + clippy). | P0 |
| 2 | Mié 16 | `register_employment`, `set_emergency_fund_ratio`, `deposit_salary` (sin adelantos). Tests con SAC de prueba. | P0 |
| 3 | Jue 17 | Adelantos: `request/approve/reject/cancel_advance`, repago automático dentro de `deposit_salary`. Tests de repago parcial y total. | P0 |
| 4 | Vie 18 | `credit.rs` (límite + score) con tests de tabla de `04-credit-model.md`. `get_history`, getters. **H1** | P0 |
| 5 | Sáb 19 | `withdraw_emergency`, `end_employment`, `set_config`, `upgrade`. Revisión de seguridad (skill `soroban-domesticpay-contract`, sección checklist). | P0 |
| 6 | Dom 20 | Scripts `deploy.sh` y `bindings.sh`. USDC testnet (trustline + faucet de Circle). Deploy y prueba manual por CLI de todo el flujo. **H2** | P0 |
| 7 | Lun 21 | Next.js + Tailwind + bindings. Wallets Kit. `/employer`: conectar, registrar, pagar con vista previa simulada. | P0 |
| 8 | Mar 22 | `/worker` versión Freighter (para no bloquear): saldo, fondo, pedir adelanto; empleador aprueba. Deploy en Vercel. **H3** | P0 |
| 9 | Mié 23 | Passkeys: Smart Account Kit, crear/conectar cuenta, `/api/send` al relayer. **Timebox: si a las 20 h no funciona, ver plan B.** | P1 |
| 10 | Jue 24 | Passkeys: firmar `request_advance`, `set_emergency_fund_ratio`, `withdraw_emergency`. **H4** (Nochebuena: día corto) | P1 |
| 11 | Vie 25 | Navidad: buffer. Solo arreglos menores si hay ganas. | — |
| 12 | Sáb 26 | `/passport/[address]` + QR. `seed-demo.sh` con historial (pagos puntuales y uno tarde, adelanto y repago). **H5** | P1 |
| 13 | Dom 27 | README para jurados, diagrama, tabla de tx hashes, sección de seguridad y limitaciones. Pulido de UI y textos. | P0 |
| 14 | Lun 28 | Grabar video (guion en `07-demo-script.md`). Completar BUIDL en DoraHacks. **H6** | P0 |
| 15 | Mar 29 | **Enviar antes de las 17:00 ART (20:00 UTC).** Solo bugfixes críticos. | P0 |

## Plan B si las passkeys se traban (día 9, 20 h)

1. Mantener la trabajadora con Freighter / Wallets Kit en la demo principal.
2. Mostrar passkeys en una ruta separada `/worker/passkey-beta` con el flujo que sí funcione (aunque sea crear cuenta + recibir pago).
3. En el README, explicar honestamente qué funciona y qué queda. No fingir.

## P2 (solo si sobra tiempo)

- Timeline en vivo con `rpc.getEvents`.
- Invitación por link: el empleador genera un link, la trabajadora crea su passkey y el registro se completa con su dirección.
- Exportar el pasaporte como PDF.
- Pool de liquidez de terceros para fondear adelantos (roadmap, no implementar si compromete H6).
