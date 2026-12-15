# 00 — Brief del producto

## Nombre y tagline

**DomesticPay** — Crédito de nómina para trabajadoras del hogar.
Tagline: **"Del trabajo informal al historial crediticio verificable."**

## Problema

- En América Latina y el Caribe hay **14,6 millones de personas en trabajo doméstico remunerado** y **más de 3 de cada 4
  trabajan en la informalidad** (OIT, 2025). Alrededor del 89% son mujeres.
- En el mundo son ~80 millones, con 83% de informalidad (OIT, *La situación del trabajo doméstico en 2025*).
- Consecuencias concretas:
  - Cobran en efectivo o por transferencia sin respaldo: **no existe registro verificable de ingresos**.
  - Sin historial, **los bancos no les prestan**; ante una emergencia recurren a prestamistas informales con intereses abusivos
    o piden adelantos "de palabra" al empleador.
  - **No tienen ahorro** para imprevistos (salud, escuela de los hijos, reparaciones).

## Solución

Un contrato inteligente en Soroban (Stellar) que actúa como "nómina programable":

1. **Split atómico del sueldo.** El empleador deposita el sueldo en USDC. En la misma transacción el contrato:
   - cobra el adelanto pendiente (si hay),
   - envía un % al **fondo de emergencia** de la trabajadora (ahorro forzoso, configurable por ella dentro de límites),
   - transfiere el resto a la trabajadora.
2. **Adelantos auto-liquidables.** La trabajadora pide un adelanto desde el celular (passkey, sin frases semilla).
   El límite lo calcula el contrato con su historial de pagos. El empleador lo aprueba y lo fondea.
   **Se cobra solo en el próximo pago**: sin riesgo de impago, sin intereses, sin intermediarios.
3. **Pasaporte crediticio portátil.** `get_credit_profile(worker)` es una función pública que certifica continuidad laboral,
   puntualidad de pagos y repago de adelantos, con un score de 0 a 1000. Cualquier microfinanciera, fintech o protocolo
   DeFi puede leerlo sin pedir permiso.

## Usuarios

| Rol | Quién es | Qué hace en DomesticPay | Wallet |
|---|---|---|---|
| **Trabajadora** (`worker`) | Empleada del hogar, cuidadora, niñera. Usa solo celular. | Ve su sueldo y su fondo, pide adelantos, comparte su pasaporte. | **Smart account con passkey** (Face ID / huella). Sin seed phrase, sin XLM para fees (relayer). |
| **Empleador/a** (`employer`) | Hogar que contrata. Puede haber varios empleadores por trabajadora. | Registra la relación laboral, paga el sueldo, aprueba adelantos. | Freighter (u otra vía Stellar Wallets Kit). Tiene USDC. |
| **Verificador** (lector público) | Microfinanciera, fintech, cooperativa. | Lee el pasaporte crediticio on-chain. | Ninguna (solo lectura). |
| **Admin** | El equipo de DomesticPay. | Configura límites globales y hace upgrades del contrato. | CLI. |

## Diferenciador frente a la competencia

| Proyecto | Qué hace | Qué le falta |
|---|---|---|
| StellarPay | SDK de nómina/facturación en Soroban, lotes, escrow, multimoneda. | Sin ahorro forzoso ni crédito por historial. |
| Stellopay Core | Escrow de nómina, desembolsos recurrentes, cumplimiento. | Sin crédito, sin foco en informalidad. |
| MeritPay | Nómina con privacidad (ZK Groth16) y transferencias SEP-41. | Sin ahorro ni adelantos. |
| **DomesticPay** | **Nómina + ahorro forzoso automático + adelanto garantizado por historial on-chain + pasaporte crediticio.** | Nicho de empleo doméstico/informal, el menos explotado. |

## Mensajes para el pitch

- "Cada pago divide atómicamente sueldo y fondo de emergencia en USDC y desbloquea adelantos instantáneos auto-liquidables,
  sin intereses abusivos ni intermediarios."
- "El historial no es una promesa: es una función pública del contrato que cualquiera puede verificar."
- "La trabajadora no necesita saber qué es una blockchain: entra con su huella."

## Alcance de la hackathon (MVP)

**Dentro:**
- Contrato con las funciones de `03-contract-spec.md`, testeado y desplegado en testnet con USDC real de testnet.
- Web con 3 vistas: empleador, trabajadora (mobile-first con passkey) y pasaporte público.
- Script de datos de demo que genere un historial creíble.

**Fuera (mencionar como roadmap):**
- Pool de liquidez de terceros para fondear adelantos (hoy fondea el empleador).
- Privacidad de montos con ZK.
- Rampas fiat (anclas SEP-24) para cobrar en moneda local.
- Integración con aportes previsionales / obra social.
- Mainnet.
