# 02 — Arquitectura

## Vista de componentes

```mermaid
flowchart LR
  subgraph Browser
    E[Empleador<br/>Freighter vía Stellar Wallets Kit]
    W[Trabajadora<br/>Passkey vía Smart Account Kit]
    V[Verificador<br/>sin wallet]
  end

  subgraph Web["web/ (Next.js en Vercel)"]
    UI[UI React]
    API["/api/send<br/>proxy al relayer (oculta API key)"]
  end

  subgraph Stellar Testnet
    DP[(Contrato DomesticPay<br/>Soroban)]
    USDC[(USDC SAC<br/>SEP-41)]
    SA[(Smart account<br/>de la trabajadora<br/>OpenZeppelin)]
  end

  REL[OpenZeppelin Relayer<br/>Channels testnet]
  RPC[Stellar RPC testnet]

  E --> UI
  W --> UI
  V --> UI
  UI -- simular / leer --> RPC
  UI -- tx firmada por empleador --> RPC
  UI -- auth firmada con passkey --> API --> REL --> RPC
  RPC --> DP
  DP -- transfer --> USDC
  SA -. __check_auth .- DP
```

## Principios

- **El contrato es el backend.** No hay base de datos propia. Todo estado (relaciones laborales, pagos, adelantos, fondo,
  score) vive en storage del contrato y se lee por simulación RPC o eventos.
- **El único servidor** es la ruta `/api/send` que reenvía transacciones de la trabajadora al relayer con la API key del lado servidor.
- **Custodia:** el contrato custodia **solo** el fondo de emergencia de cada trabajadora. El neto va directo a su smart account.
  Los adelantos los fondea el empleador directamente a la trabajadora.

## Flujos principales

### 1. Alta de relación laboral
```mermaid
sequenceDiagram
  participant E as Empleador
  participant DP as DomesticPay
  E->>DP: register_employment(employer, worker, salary, period_ledgers)
  DP-->>DP: employer.require_auth()
  DP-->>DP: guarda Employment, agrega employer a WorkerEmployers
  DP-->>E: evento EmploymentRegistered
```

### 2. Pago de sueldo con repago automático (el corazón del producto)
```mermaid
sequenceDiagram
  participant E as Empleador
  participant DP as DomesticPay
  participant T as USDC (SAC)
  participant W as Trabajadora
  E->>DP: deposit_salary(employer, worker, gross)
  DP->>DP: employer.require_auth()
  DP->>DP: repaid = min(advance.outstanding, gross)
  DP->>DP: emergency = (gross - repaid) * ratio_bps / 10000
  DP->>DP: net = gross - repaid - emergency
  DP->>T: transfer(employer -> contrato, emergency)
  DP->>T: transfer(employer -> worker, net)
  Note over DP,T: repaid no se mueve: el empleador fondeó el adelanto,<br/>así que simplemente paga menos (net-off)
  DP->>DP: actualiza Employment, Stats, Vault, Advance, Pay(worker, n)
  DP-->>W: evento SalaryDeposited{gross, repaid, emergency, net, on_time}
```
Todo ocurre en **una sola invocación**: o se ejecuta completo o revierte.

### 3. Adelanto de sueldo
```mermaid
sequenceDiagram
  participant W as Trabajadora (passkey)
  participant DP as DomesticPay
  participant E as Empleador
  participant T as USDC
  W->>DP: get_credit_limit(worker, employer)  (lectura)
  W->>DP: request_advance(worker, employer, amount)  (vía relayer)
  DP->>DP: worker.require_auth(); amount <= limit
  E->>DP: approve_advance(employer, worker)
  DP->>T: transfer(employer -> worker, amount)
  DP-->>W: evento AdvanceApproved
  Note over E,DP: En el próximo deposit_salary se descuenta automáticamente
```

### 4. Pasaporte crediticio
`/passport/[address]` simula `get_credit_profile(worker)` sin wallet y muestra score, tier y métricas.
Incluye QR / link para compartir. Es la "atestación portátil de ingresos".

## Decisiones de arquitectura relevantes

Ver `09-decisions.md` (ADR-001 a ADR-010): quién fondea el adelanto, net-off vs. doble transferencia,
multi-empleador, tiempo medido en ledgers, comprimido para la demo, privacidad, etc.
