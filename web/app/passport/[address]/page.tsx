import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CreditProfile } from "domesticpay";
import {
  CONTRACT_ID,
  EXPLORER_CONTRACT_URL,
  NETWORK,
  getCreditProfile,
  isValidStellarAddress,
} from "@/lib/contract";
import { contractErrorMessage } from "@/lib/errors";
import { bpsToPercent, formatBps, formatUsdc } from "@/lib/format";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ address: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { address } = await params;
  return {
    title: `Pasaporte crediticio · ${address.slice(0, 6)}…${address.slice(-4)} — DomesticPay`,
  };
}

const TIER_INFO: Record<string, { label: string; hint: string; badge: string }> =
  {
    A: {
      label: "Nivel A",
      hint: "Historial excelente",
      badge: "border-tinta bg-tinta text-hueso",
    },
    B: {
      label: "Nivel B",
      hint: "Muy buen historial",
      badge: "border-coral bg-coral text-tinta",
    },
    C: {
      label: "Nivel C",
      hint: "Historial en camino",
      badge: "border-coral/50 bg-coral/15 text-tinta",
    },
    D: {
      label: "Nivel D",
      hint: "Historial inicial",
      badge: "border-tinta/20 bg-tinta/10 text-tinta",
    },
    NEW: {
      label: "Nuevo",
      hint: "Aún sin historial suficiente",
      badge: "border-tinta/20 bg-white text-tinta",
    },
  };

type LoadResult =
  | { ok: true; profile: CreditProfile }
  | { ok: false; error: string };

async function loadProfile(address: string): Promise<LoadResult> {
  if (!isValidStellarAddress(address)) {
    return {
      ok: false,
      error:
        "La dirección no es válida. Debe empezar con G y tener 56 caracteres.",
    };
  }
  try {
    const profile = await getCreditProfile(address);
    return { ok: true, profile };
  } catch (error) {
    return { ok: false, error: contractErrorMessage(error) };
  }
}

function formatIssuedAt(timestamp: number | bigint): string {
  const millis = Number(timestamp) * 1000;
  if (!Number.isFinite(millis) || millis <= 0) return "Fecha no disponible";
  const formatted = new Intl.DateTimeFormat("es-419", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(millis));
  return `${formatted} UTC`;
}

function buildBars(profile: CreditProfile) {
  const clampBps = (bps: number) =>
    Math.max(0, Math.min(10_000, Number.isFinite(bps) ? Math.round(bps) : 0));

  const avgIncome = BigInt(profile.avg_income);
  const vaultBalance = BigInt(profile.vault_balance);

  // Visual-only representation of the four components already scored by the
  // contract. Score and tier are always read from `get_credit_profile`.
  const tenureBps = Math.floor(
    (Math.min(profile.total_deposits, 12) * 10_000) / 12,
  );
  const savingsBps =
    avgIncome > 0n
      ? clampBps(Number((vaultBalance * 10_000n) / avgIncome))
      : 0;

  const paymentsWord = profile.total_deposits === 1 ? "pago" : "pagos";

  return [
    {
      label: "Puntualidad",
      detail: `${profile.on_time_deposits} de ${profile.total_deposits} ${paymentsWord} a tiempo`,
      bps: clampBps(profile.punctuality_bps),
      color: "bg-tinta",
    },
    {
      label: "Antigüedad",
      detail: `${profile.total_deposits} de 12 ${paymentsWord}`,
      bps: clampBps(tenureBps),
      color: "bg-tinta/60",
    },
    {
      label: "Repago",
      detail:
        profile.advances_taken === 0
          ? "Sin adelantos pedidos"
          : `${profile.advances_repaid} de ${profile.advances_taken} adelantos pagados`,
      bps: clampBps(profile.repayment_bps),
      color: "bg-coral",
    },
    {
      label: "Ahorro",
      detail: `${formatUsdc(profile.vault_balance)} en tu fondo de emergencia`,
      bps: savingsBps,
      color: "bg-coral/60",
    },
  ];
}

export default async function PassportPage({ params }: PageProps) {
  const { address } = await params;
  const result = await loadProfile(address);

  if (!result.ok) {
    return (
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-20">
        <div
          role="alert"
          className="rounded-3xl border border-coral/40 bg-coral/10 p-8"
        >
          <p className="text-sm font-semibold uppercase tracking-wide text-tinta">
            Pasaporte crediticio
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-tinta">
            No pudimos mostrar este pasaporte
          </h1>
          <p className="mt-4 leading-relaxed text-tinta/80">{result.error}</p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-tinta/20 bg-white px-5 py-2.5 text-sm font-semibold text-tinta hover:border-coral hover:text-coral"
          >
            Volver al inicio
          </Link>
        </div>
      </main>
    );
  }

  const { profile } = result;
  const tierKey =
    String(profile.tier).replace(/\0/g, "").trim().toUpperCase() || "NEW";
  const tier = TIER_INFO[tierKey] ?? {
    label: `Nivel ${tierKey}`,
    hint: "Datos del contrato",
    badge: "border-tinta/20 bg-tinta/10 text-tinta",
  };
  const bars = buildBars(profile);
  const issuedAt = formatIssuedAt(profile.issued_at_timestamp);
  const shortAddress = `${address.slice(0, 6)}…${address.slice(-6)}`;
  const cliCommand = `stellar contract invoke --id ${CONTRACT_ID} --network ${NETWORK} -- get_credit_profile --worker ${address}`;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12 print:max-w-none print:px-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/"
          className="text-sm font-medium text-tinta/70 hover:text-coral"
        >
          ← Volver al inicio
        </Link>
        <span className="rounded-full border border-coral/40 bg-coral/10 px-3 py-1 text-xs font-semibold text-tinta">
          Datos públicos · Stellar {NETWORK === "testnet" ? "Testnet" : NETWORK}
        </span>
      </div>

      <article className="overflow-hidden rounded-3xl border border-tinta/10 bg-white shadow-xl print:border-tinta/30 print:shadow-none">
        <div className="h-2 bg-gradient-to-r from-tinta via-tinta/80 to-coral" />

        <div className="p-6 sm:p-10">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b border-tinta/10 pb-6">
            <div>
              <div className="flex items-center gap-2">
                <Image
                  src="/brand/mark.svg"
                  alt=""
                  aria-hidden="true"
                  width={28}
                  height={20}
                  unoptimized
                />
                <p className="text-xs font-semibold uppercase tracking-wide text-tinta/70">
                  DomesticPay · Pasaporte crediticio
                </p>
              </div>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-tinta sm:text-4xl">
                Historial verificable
              </h1>
              <p className="mt-2 font-mono text-xs text-tinta/60" title={address}>
                Titular: {shortAddress}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-tinta/50">
                Modelo de score
              </p>
              <p className="mt-1 text-sm font-semibold text-tinta/80">
                Versión {profile.version}
              </p>
            </div>
          </header>

          <section
            aria-label="Score crediticio"
            className="grid gap-6 py-8 sm:grid-cols-[1fr_auto] sm:items-end"
          >
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-tinta/60">
                Score crediticio
              </p>
              <p className="mt-2 flex items-baseline gap-2">
                <span className="text-7xl font-black leading-none tracking-tight text-tinta">
                  {profile.score}
                </span>
                <span className="text-lg font-semibold text-tinta/50">
                  / 1000
                </span>
              </p>
            </div>
            <div
              className={`rounded-2xl border px-6 py-4 text-center ${tier.badge}`}
            >
              <p className="text-xs font-semibold uppercase tracking-wide">
                {tier.label}
              </p>
              <p
                className={`mt-1 font-black leading-none ${
                  tierKey.length > 1 ? "text-3xl" : "text-5xl"
                }`}
              >
                {tierKey}
              </p>
              <p className="mt-2 text-xs font-medium">{tier.hint}</p>
            </div>
          </section>

          <section
            aria-label="Componentes del score"
            className="border-t border-tinta/10 pt-8"
          >
            <h2 className="text-sm font-semibold uppercase tracking-wide text-tinta/60">
              Tus cuatro pilares
            </h2>
            <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {bars.map((bar) => {
                const percent = bpsToPercent(bar.bps);
                return (
                  <div key={bar.label}>
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-sm font-semibold text-tinta">
                        {bar.label}
                      </p>
                      <span className="text-sm font-bold text-tinta/80">
                        {formatBps(bar.bps)}
                      </span>
                    </div>
                    <div
                      className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-tinta/10"
                      role="progressbar"
                      aria-label={bar.label}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(percent)}
                    >
                      <div
                        className={`h-full rounded-full ${bar.color}`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-tinta/60">{bar.detail}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <section
            aria-label="Métricas"
            className="mt-10 border-t border-tinta/10 pt-8"
          >
            <h2 className="text-sm font-semibold uppercase tracking-wide text-tinta/60">
              Métricas del historial
            </h2>
            <dl className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-tinta/10 bg-hueso p-4">
                <dt className="text-xs font-medium text-tinta/60">
                  Pagos totales
                </dt>
                <dd className="mt-1 text-2xl font-bold text-tinta">
                  {profile.total_deposits}
                </dd>
                <p className="mt-1 text-xs text-tinta/60">
                  {profile.on_time_deposits} a tiempo
                </p>
              </div>
              <div className="rounded-2xl border border-tinta/10 bg-hueso p-4">
                <dt className="text-xs font-medium text-tinta/60">
                  Ingreso promedio
                </dt>
                <dd className="mt-1 text-xl font-bold leading-tight text-tinta sm:text-2xl">
                  {formatUsdc(profile.avg_income)}
                </dd>
                <p className="mt-1 text-xs text-tinta/60">por pago</p>
              </div>
              <div className="rounded-2xl border border-tinta/10 bg-hueso p-4">
                <dt className="text-xs font-medium text-tinta/60">
                  Empleadores activos
                </dt>
                <dd className="mt-1 text-2xl font-bold text-tinta">
                  {profile.active_employers}
                </dd>
                <p className="mt-1 text-xs text-tinta/60">
                  {profile.active_employers === 1
                    ? "relación activa"
                    : "relaciones activas"}
                </p>
              </div>
              <div className="rounded-2xl border border-tinta/10 bg-hueso p-4">
                <dt className="text-xs font-medium text-tinta/60">
                  Adelantos repagados
                </dt>
                <dd className="mt-1 text-2xl font-bold text-tinta">
                  {profile.advances_repaid}
                </dd>
                <p className="mt-1 text-xs text-tinta/60">
                  {profile.advances_taken > 0
                    ? `de ${profile.advances_taken} pedidos`
                    : "sin adelantos pedidos"}
                </p>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-tinta/10 px-4 py-3 text-sm text-tinta/70">
              <span>
                Emitido en el ledger{" "}
                <span className="font-mono font-semibold text-tinta">
                  {profile.issued_at_ledger}
                </span>
              </span>
              <span className="text-xs text-tinta/60">{issuedAt}</span>
            </div>
          </section>
        </div>
      </article>

      <section className="mt-8 rounded-3xl border border-tinta/10 bg-white p-6 sm:p-8 print:mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-tinta">
            Verifícalo tú mismo
          </h2>
          <a
            href={EXPLORER_CONTRACT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-coral underline-offset-4 hover:underline"
          >
            Ver contrato en stellar.expert ↗
          </a>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-tinta/70">
          Este pasaporte se lee directamente del contrato público de DomesticPay
          en Stellar {NETWORK === "testnet" ? "Testnet" : NETWORK}. No necesitas
          iniciar sesión ni conectar ninguna cuenta. El score y el nivel los
          calcula el contrato; esta página solo los muestra.
        </p>

        <div className="mt-5 space-y-4 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-tinta/60">
              Contrato
            </p>
            <code className="mt-1 block break-all rounded-xl bg-hueso px-3 py-2 font-mono text-xs text-tinta">
              {CONTRACT_ID}
            </code>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-tinta/60">
                Función llamada
              </p>
              <code className="mt-1 block rounded-xl bg-hueso px-3 py-2 font-mono text-xs text-tinta">
                get_credit_profile
              </code>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-tinta/60">
                Dirección de la trabajadora
              </p>
              <code className="mt-1 block break-all rounded-xl bg-hueso px-3 py-2 font-mono text-xs text-tinta">
                {address}
              </code>
            </div>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-tinta/60">
              Comando equivalente
            </p>
            <pre className="mt-1 overflow-x-auto rounded-xl bg-tinta p-4 font-mono text-xs leading-relaxed text-hueso">
              <code>{cliCommand}</code>
            </pre>
          </div>
        </div>
      </section>
    </main>
  );
}
