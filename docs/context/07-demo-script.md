# 07 — Demo: datos de prueba y guion del video

## Personajes de la demo

- **Rosa** — trabajadora del hogar. Trabaja para dos familias. Usa su celular con huella.
- **Familia García** — empleador principal (sueldo **8 USDC** por período en la demo).
- **Familia López** — segundo empleador (sueldo **4 USDC** por período). Muestra el soporte multi-empleador.

> **Montos escalados.** El faucet de Circle entrega ~10–20 USDC de testnet por pedido, con límite de frecuencia por dirección
> (ver ADR-010). Por eso la demo usa sueldos chicos con **USDC real de testnet**. En la UI y el README se aclara:
> "Montos de testnet escalados; en producción, sueldos reales". Necesidad total aproximada: ~32 USDC para García y ~8 para López
> (varias solicitudes al faucet, desde varias direcciones si hace falta, consolidando con pagos).

> Los nombres son ficticios. No usar nombres de personas reales.

## Compresión de tiempo

En testnet un mes real es inviable. Para la demo, cada relación se registra con `period_ledgers` corto:
- `period_ledgers = 24` (≈2 minutos) → gracia del 20% ≈ 5 ledgers.
- El script espera entre pagos para que el historial sea real (ledgers reales, no falsificados).
- En la UI y el README se aclara: "En la demo, 1 período = ~2 minutos; en producción, 1 mes."

## `scripts/seed-demo.sh` (lo que debe hacer)

1. Crear y fondear identidades: `garcia`, `lopez` (y `rosa` solo si la demo usa wallet clásica; con passkey, Rosa se crea desde la web y se pasa su `C...` como argumento).
2. Trustline USDC + fondos de faucet para `garcia` y `lopez` (o el token de fallback, ver skill `stellar-testnet-deploy`).
3. `register_employment` García→Rosa (8 USDC = `80000000`, 24 ledgers) y López→Rosa (4 USDC = `40000000`, 24 ledgers).
4. Pago 1 García (a tiempo). Esperar ~2 min. Pago 2 García (a tiempo). Pago 1 López.
5. Esperar ~2 min. Pago 3 García (a tiempo). Ahora Rosa tiene 3 pagos con García → límite 40% de 8 = 3,20 USDC.
6. (En vivo en el video) Rosa pide adelanto de 3 USDC → García aprueba → próximo pago de García (8 USDC) muestra repago 3, fondo 0,50, neto 4,50.
7. Opcional: dejar pasar más de período + gracia y pagar a López tarde para mostrar el chip "tarde" y su efecto en el score.
8. Imprimir al final: contract ID, dirección de Rosa, y los hashes de cada tx con link a stellar.expert → pegarlos en el README.

## Guion del video (2:30–3:00)

| Tiempo | Pantalla | Locución (resumen) |
|---|---|---|
| 0:00–0:20 | Slide con dato OIT | "14,6 millones de trabajadoras del hogar en LATAM; más de 3 de cada 4 en la informalidad. Sin recibo de sueldo no hay crédito." |
| 0:20–0:35 | Landing | "DomesticPay: del trabajo informal al historial crediticio verificable, sobre Stellar." |
| 0:35–1:05 | `/worker` en celular | Rosa entra con su huella. Sin seed phrase, sin comprar XLM. Ve saldo, fondo de emergencia y su score. |
| 1:05–1:35 | `/worker` → pedir adelanto | Slider hasta el límite que calcula el contrato con su historial (3,20). Pide 3 USDC. |
| 1:35–2:05 | `/employer` | García aprueba. Luego paga el sueldo: vista previa del split → firma → tarjeta con repago 3,00, fondo 0,50, neto 4,50. |
| 2:05–2:20 | stellar.expert | La misma tx: una sola transacción, transferencias SEP-41 en USDC. "Cero simulaciones." |
| 2:20–2:45 | `/passport/<Rosa>` | Score, tier, puntualidad. "Cualquier microfinanciera puede leer esto on-chain sin pedirle permiso a nadie." |
| 2:45–3:00 | Slide final | Rúbrica en una línea, roadmap (pool de liquidez, rampas fiat, ZK) y links. |

Consejos: grabar a 1080p, tener todo pre-cargado, usar dos navegadores (empleador en desktop, trabajadora en emulación mobile o celular real),
subtítulos en inglés si la locución es en español.
