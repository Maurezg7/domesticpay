# 05 — Especificación del frontend

## Stack

- **Next.js (App Router) + TypeScript + Tailwind**, desplegado en **Vercel**.
  Se elige Next.js (y no Vite puro) porque necesitamos **una ruta de servidor** (`/api/send`) para reenviar
  transacciones de passkey al relayer sin exponer la API key.
- `@stellar/stellar-sdk` (v16+; ya incluye lo que antes era `stellar-base`).
- Bindings TS del contrato generados con `stellar contract bindings typescript` en `web/packages/domesticpay`.
- Empleador: **Stellar Wallets Kit v2** (`@creit-tech/stellar-wallets-kit`, se instala desde JSR).
- Trabajadora: **Smart Account Kit** (`smart-account-kit`) + **OpenZeppelin Relayer / Channels**.
- **bun** como gestor de paquetes y runner (`bun install`, `bun run dev`, `bun run build`). Node 22+ para compatibilidad.

## Idioma y tono

UI en **inglés** (ADR-019: la hackathon es internacional), frases cortas y sin jerga cripto. Antes era español con tuteo.
Montos siempre en USDC con 2 decimales y su equivalente aproximado en moneda local como texto secundario (opcional, sin oráculo: fijo y marcado como "aprox.").

## Rutas y pantallas

### `/` — Landing
- Hero: tagline + 3 bullets (sueldo dividido automáticamente, adelantos sin intereses, pasaporte crediticio).
- Dos CTAs: "Soy empleador/a" → `/employer`, "Soy trabajadora" → `/worker`.
- Bloque "Cómo funciona" con el diagrama del split (gross → repago / fondo / neto).
- Footer con contract ID y link a stellar.expert (prueba de que es real).

### `/employer` — Panel del empleador (desktop-first)
1. **Conectar wallet** (Wallets Kit, red testnet). Mostrar saldo USDC.
2. **Mis trabajadoras**: lista de relaciones (`get_employers` no sirve aquí; guardar en `localStorage` las direcciones que el empleador registró
   y además leer `get_employment(employer, worker)` de cada una). Botón "Agregar trabajadora" → formulario
   (dirección de la trabajadora o link de invitación, sueldo, período).
3. **Pagar sueldo**: monto prellenado con el sueldo pactado. **Vista previa del split** obtenida por **simulación** de
   `deposit_salary` (el `.result` del `AssembledTransaction`), nunca calculada en el cliente. Botón "Pagar" → firma y envía.
   Al confirmar: tarjeta con los 3 montos y link a la tx en stellar.expert.
4. **Adelantos pendientes**: si `get_advance` está en `Requested`, mostrar monto y botones Aprobar / Rechazar.
5. **Historial** de pagos a esa trabajadora (`get_history`, filtrar por employer).

### `/worker` — App de la trabajadora (mobile-first, botones grandes, poco texto)
1. **Entrar con huella / Face ID** (passkey). Primera vez: "Crear mi cuenta" → `createWallet`. Luego `connectWallet`.
   Mostrar la dirección `C...` como "Mi código para cobrar" con botón copiar y QR (se lo pasa al empleador).
2. **Inicio**: saldo disponible (USDC en su smart account), **Fondo de emergencia** (`get_vault_balance`), score y tier en grande.
3. **Pedir adelanto**: elegir empleador (si tiene varios), slider de 0 a `get_credit_limit`, texto claro:
   "Se descuenta automáticamente de tu próximo sueldo. Sin intereses." → `request_advance`. Estado: pendiente / aprobado.
4. **Mi ahorro**: cambiar % (slider entre min y max de `get_config`) → `set_emergency_fund_ratio`. Botón "Retirar para una emergencia" → `withdraw_emergency`.
5. **Mis pagos**: línea de tiempo de `get_history` con chips "a tiempo / tarde" y desglose de cada pago.
6. **Compartir mi pasaporte**: link a `/passport/<C...>` + QR.

### `/passport/[address]` — Pasaporte crediticio público (sin wallet)
- Lee `get_credit_profile` por simulación (sin firmar).
- Score grande (0–1000) con tier, y 4 barras: Puntualidad, Antigüedad, Repago, Ahorro.
- Métricas: pagos totales, ingreso promedio, empleadores activos, adelantos repagados, emitido en ledger N / fecha.
- Sección "Verifícalo tú mismo": contract ID, función llamada y comando CLI equivalente:
  `stellar contract invoke --id <ID> --network testnet -- get_credit_profile --worker <ADDR>`
- Diseño tipo credencial / tarjeta, imprimible.

### `/api/send` — Proxy al relayer (servidor)
- Recibe la transacción/auth firmada por la passkey desde el navegador y la reenvía al OpenZeppelin Relayer (Channels testnet)
  agregando la API key desde variables de entorno (`RELAYER_API_KEY`). Nunca exponer la key en el cliente.
- Validar que la invocación sea al contrato DomesticPay (allowlist del contract ID) para que nadie use nuestro relayer gratis.

## Lectura de datos

- Todas las lecturas = simulación de los getters vía bindings (no requieren firma).
- Refrescar después de cada tx confirmada. Opcional: polling cada 10 s en `/worker`.
- Opcional (nice to have): leer eventos `SalaryDeposited` con `rpc.getEvents` para una timeline en vivo.

## Variables de entorno (`web/.env.local`)

```
NEXT_PUBLIC_NETWORK=testnet
NEXT_PUBLIC_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_NETWORK_PASSPHRASE=Test SDF Network ; September 2015
NEXT_PUBLIC_DOMESTICPAY_CONTRACT_ID=C...
NEXT_PUBLIC_USDC_CONTRACT_ID=C...
NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH=...        # de la doc oficial, no inventar
NEXT_PUBLIC_WEBAUTHN_VERIFIER_ADDRESS=C...     # de la doc oficial, no inventar
RELAYER_URL=https://channels.openzeppelin.com/testnet
RELAYER_API_KEY=...                            # solo servidor
```

## Criterios de calidad UI

- Estados de carga y error en cada tx (pending → confirmada con link → error legible traducido desde el código de `Error`).
- Mapear códigos de error del contrato a mensajes claros en inglés (tabla en `web/lib/errors.ts`).
- Accesible: contraste AA, botones ≥ 44px en mobile, `aria-live` en confirmaciones.
- Nada de jerga: decir "fondo de emergencia", no "vault"; "código para cobrar", no "address".
