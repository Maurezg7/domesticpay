"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Advance, PaymentRecord } from "domesticpay";
import { AnimatedAmount, AnimeReveal, FundTile } from "@/components/anime";
import { CopyButton } from "@/components/copy-button";
import { CountUp } from "@/components/kinetic-text";
import {
  actionErrorMessage,
  shortAddress,
  txExplorerUrl,
  type TxStep,
} from "@/lib/tx";
import {
  formatBps,
  formatPeriod,
  stroopsToUsdc,
  usdcToStroops,
} from "@/lib/format";
import { isValidStellarAddress } from "@/lib/contract";
import { connectWallet, disconnectWallet, restoreWallet } from "@/lib/wallet";
import {
  acceptEmployment,
  cancelAdvance,
  declineEmployment,
  fetchWorkerOverview,
  requestAdvance,
  setEmergencyRatio,
  withdrawEmergency,
  type EmployerLink,
  type EmploymentOffer,
  type WorkerOverview,
} from "@/lib/worker";

type ActionKind =
  "accept" | "decline" | "advance" | "cancel" | "ratio" | "withdraw";
type ActionState =
  | { kind: ActionKind; phase: "busy"; step: TxStep }
  | { kind: ActionKind; phase: "done"; title: string; hash: string }
  | { kind: ActionKind; phase: "error"; message: string };

const STEP_LABEL: Record<TxStep, string> = {
  preparing: "Preparando la operación…",
  signing: "Firma en tu billetera…",
  sending: "Enviando a la red…",
};

const STROOPS_PER_CENT = 100_000n;
const REFRESH_MS = 15_000;

const BIG_BUTTON =
  "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-coral px-6 text-base font-bold text-ink transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50";
const DARK_BUTTON =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ink px-5 text-sm font-bold text-bone transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50";
const GHOST_BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ink/20 bg-white px-4 text-sm font-semibold text-ink transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral disabled:cursor-not-allowed disabled:opacity-50";
const CARD =
  "rounded-3xl border border-mist bg-white p-5 dp-shadow-layered sm:p-6";
const SECTION_TITLE = "text-lg font-extrabold tracking-tight text-ink";

function formatDate(record: PaymentRecord): string {
  const seconds = Number(record.timestamp);
  if (!seconds) return `Ledger ${record.ledger}`;
  return new Date(seconds * 1000).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Amount({
  stroops,
  className = "",
}: {
  stroops: bigint;
  className?: string;
}) {
  return (
    <span className={`dp-tnum ${className}`}>
      {stroopsToUsdc(stroops)}{" "}
      <span className="text-[0.6em] font-medium opacity-60">USDC</span>
    </span>
  );
}

function ActionFeedback({
  state,
  kind,
}: {
  state: ActionState | null;
  kind: ActionKind;
}) {
  if (!state || state.kind !== kind) return null;
  if (state.phase === "busy") {
    return (
      <p
        role="status"
        aria-live="polite"
        className="mt-3 flex items-center gap-2 text-sm font-semibold text-ink/70"
      >
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 animate-pulse rounded-full bg-coral"
        />
        {STEP_LABEL[state.step]}
      </p>
    );
  }
  if (state.phase === "done") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mt-3 rounded-2xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-ink"
      >
        <p className="font-bold">✓ {state.title}</p>
        {state.hash && (
          <a
            href={txExplorerUrl(state.hash)}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block font-semibold text-coral-ink underline-offset-4 hover:underline"
          >
            Ver la operación en stellar.expert ↗
          </a>
        )}
      </div>
    );
  }
  return (
    <p
      role="alert"
      className="mt-3 rounded-2xl border border-coral/40 bg-coral/10 px-4 py-3 text-sm text-ink"
    >
      {state.message}
    </p>
  );
}

export function WorkerApp() {
  const [address, setAddress] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [overview, setOverview] = useState<WorkerOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [action, setAction] = useState<ActionState | null>(null);
  const busy = action?.phase === "busy";
  const busyRef = useRef(false);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  const load = useCallback(async (worker: string) => {
    try {
      const data = await fetchWorkerOverview(worker);
      setOverview(data);
      setLoadError(null);
    } catch (error) {
      setLoadError(actionErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    restoreWallet().then((restored) => {
      if (cancelled) return;
      setRestoring(false);
      if (restored) {
        setAddress(restored);
        void load(restored);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Keep balances fresh while the app is open (payments arrive from the employer).
  useEffect(() => {
    if (!address) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && !busyRef.current)
        void load(address);
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [address, load]);

  const onConnect = async () => {
    setConnecting(true);
    setConnectError(null);
    try {
      const connected = await connectWallet();
      setAddress(connected);
      await load(connected);
    } catch (error) {
      setConnectError(actionErrorMessage(error));
    } finally {
      setConnecting(false);
    }
  };

  const onDisconnect = async () => {
    await disconnectWallet();
    setAddress(null);
    setOverview(null);
    setAction(null);
  };

  const run = async (
    kind: ActionKind,
    title: string,
    fn: (onStep: (s: TxStep) => void) => Promise<{ hash: string }>,
  ) => {
    if (!address) return;
    setAction({ kind, phase: "busy", step: "preparing" });
    try {
      const { hash } = await fn((step) =>
        setAction({ kind, phase: "busy", step }),
      );
      setAction({ kind, phase: "done", title, hash });
      await load(address);
    } catch (error) {
      setAction({ kind, phase: "error", message: actionErrorMessage(error) });
    }
  };

  if (restoring) {
    return (
      <main
        className="dp-shell flex-1 py-10 md:grid md:grid-cols-2 md:items-start md:gap-6 xl:grid-cols-3"
        aria-busy="true"
      >
        <div className="h-48 animate-pulse rounded-3xl bg-mist/70" />
        <div className="mt-4 h-28 animate-pulse rounded-3xl bg-mist/50" />
      </main>
    );
  }

  if (!address) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12">
        <div className={`${CARD} text-center`}>
          <Image
            src="/brand/mark-3d-480.webp"
            alt=""
            width={480}
            height={480}
            priority
            className="mx-auto h-28 w-28 mix-blend-multiply"
          />
          <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-ink">
            Tu sueldo, tu ahorro y tu historial.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-ink/70">
            Mira lo que cobraste, cuida tu fondo de emergencia y pide un
            adelanto sin intereses cuando lo necesites.
          </p>
          <button
            type="button"
            onClick={onConnect}
            disabled={connecting}
            className={`${BIG_BUTTON} mt-7`}
          >
            {connecting ? "Conectando…" : "Entrar con mi billetera"}
          </button>
          <p className="mt-3 text-xs text-ink/55">
            Usa Freighter en la red de prueba (testnet). Pronto podrás entrar
            con tu huella.
          </p>
          {connectError && (
            <p
              role="alert"
              className="mt-4 rounded-2xl border border-coral/40 bg-coral/10 px-4 py-3 text-sm text-ink"
            >
              {connectError}
            </p>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="dp-shell flex-1 pb-16 pt-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-ink/60">
          Hola 👋{" "}
          <span className="dp-tnum text-ink">{shortAddress(address)}</span>
        </p>
        <button
          type="button"
          onClick={onDisconnect}
          className="text-sm font-semibold text-ink/60 underline-offset-4 hover:text-coral hover:underline"
        >
          Salir
        </button>
      </div>

      {loadError && !overview && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-coral/40 bg-coral/10 px-4 py-3 text-sm text-ink"
        >
          {loadError}{" "}
          <button
            type="button"
            className="font-bold underline"
            onClick={() => void load(address)}
          >
            Reintentar
          </button>
        </div>
      )}

      {!overview && !loadError && (
        <div
          aria-busy="true"
          className="mt-4 space-y-4 md:grid md:grid-cols-2 md:gap-6 md:space-y-0 xl:grid-cols-3"
        >
          <div className="h-44 animate-pulse rounded-3xl bg-ink/80" />
          <div className="h-24 animate-pulse rounded-3xl bg-mist/70" />
          <div className="h-56 animate-pulse rounded-3xl bg-mist/50" />
        </div>
      )}

      {overview && (
        <div className="mt-4 space-y-5 md:grid md:grid-cols-2 md:items-start md:gap-6 md:space-y-0 xl:grid-cols-3">
          <div className="space-y-5 md:row-span-2 xl:row-span-1">
            {overview.offers.length > 0 && (
              <OffersSection
                offers={overview.offers}
                busy={busy}
                action={action}
                onAccept={(employer) =>
                  run(
                    "accept",
                    "Aceptaste la relación laboral. Desde su próximo pago, suma a tu historial.",
                    (s) => acceptEmployment(address, employer, s),
                  )
                }
                onDecline={(employer) =>
                  run("decline", "Rechazaste la oferta.", (s) =>
                    declineEmployment(address, employer, s),
                  )
                }
              />
            )}
            <ScoreCard overview={overview} address={address} />
            <Balances overview={overview} />
            <PayCode address={address} />
          </div>
          <div className="space-y-5">
            {overview.employers.length === 0 && overview.offers.length === 0 ? (
              <EmptyState />
            ) : (
              <AdvanceSection
                employers={overview.employers}
                busy={busy}
                action={action}
                onRequest={(employer, amount) =>
                  run(
                    "advance",
                    "Pedido enviado. Tu empleador/a tiene que aprobarlo.",
                    (s) => requestAdvance(address, employer, amount, s),
                  )
                }
                onCancel={(employer) =>
                  run("cancel", "Cancelaste el pedido de adelanto.", (s) =>
                    cancelAdvance(address, employer, s),
                  )
                }
              />
            )}
            <SavingsSection
              overview={overview}
              busy={busy}
              action={action}
              onRatio={(bps) =>
                run(
                  "ratio",
                  `Desde tu próximo sueldo se guarda el ${formatBps(bps)}.`,
                  (s) => setEmergencyRatio(address, bps, s),
                )
              }
              onWithdraw={(amount) =>
                run(
                  "withdraw",
                  `Retiraste ${stroopsToUsdc(amount)} USDC a tu billetera.`,
                  (s) => withdrawEmergency(address, amount, s),
                )
              }
            />
          </div>
          <div className="space-y-5 md:col-start-2 xl:col-start-3 xl:row-start-1">
            <PaymentsSection history={overview.history} />
            <ShareSection address={address} />
          </div>
        </div>
      )}
    </main>
  );
}

function ScoreCard({
  overview,
  address,
}: {
  overview: WorkerOverview;
  address: string;
}) {
  const { profile } = overview;
  const isNew = profile.tier === "NEW";
  return (
    <section
      aria-label="Tu pasaporte crediticio"
      className="overflow-hidden rounded-3xl bg-gradient-to-br from-ink-soft via-ink to-[#091220] p-6 text-bone dp-shadow-card-ink"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-bone/60">
          Tu score
        </p>
        <Link
          href={`/passport/${address}`}
          className="text-xs font-semibold text-coral-ink underline-offset-4 hover:underline"
        >
          Ver mi pasaporte →
        </Link>
      </div>
      <div className="mt-2 flex items-end justify-between gap-4">
        <p className="dp-tnum flex items-baseline gap-2">
          <span className="text-6xl font-black leading-none tracking-[-0.03em]">
            {isNew ? "—" : <CountUp value={profile.score} />}
          </span>
          <span className="text-sm font-semibold text-bone/45">/ 1000</span>
        </p>
        <div className="rounded-2xl bg-coral px-4 py-2.5 text-center text-ink">
          <p className="text-[10px] font-bold uppercase tracking-wider">
            Nivel
          </p>
          <p className="text-2xl font-black leading-none">
            {isNew ? "Nueva" : profile.tier}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm text-bone/70">
        {isNew
          ? "Tu score aparece con tu primer sueldo registrado."
          : `${profile.on_time_deposits} de ${profile.total_deposits} pagos a tiempo.`}
      </p>
    </section>
  );
}

function LiveAmount({ stroops }: { stroops: bigint }) {
  return (
    <span className="mt-1 block text-2xl font-extrabold text-ink">
      <AnimatedAmount stroops={stroops} />{" "}
      <span className="text-[0.6em] font-medium opacity-60">USDC</span>
    </span>
  );
}

function Balances({ overview }: { overview: WorkerOverview }) {
  return (
    <section aria-label="Tus saldos" className="grid grid-cols-2 gap-3">
      <div className="rounded-3xl border border-mist bg-white p-4">
        <p className="text-xs font-semibold text-ink/60">Disponible</p>
        <LiveAmount stroops={overview.wallet} />
        <p className="mt-1 text-[11px] text-ink/50">En tu billetera</p>
      </div>
      <FundTile
        className="rounded-3xl border border-success/30 bg-success/10 p-4"
        stroops={overview.vault}
        title={
          <p className="text-xs font-semibold text-ink/70">
            Fondo de emergencia
          </p>
        }
        footer={
          <p className="mt-1 text-[11px] text-ink/60">
            Guardas el {formatBps(overview.ratioBps)} de cada sueldo
          </p>
        }
      />
    </section>
  );
}

function PayCode({ address }: { address: string }) {
  const [qr, setQr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const toggleQr = async () => {
    if (!qr) {
      // The SVG is injected as HTML: only encode a well-formed Stellar address.
      if (!isValidStellarAddress(address)) return;
      const { default: qrcode } = await import("qrcode-generator");
      const code = qrcode(0, "M");
      code.addData(address);
      code.make();
      setQr(code.createSvgTag({ cellSize: 5, margin: 2, scalable: true }));
    }
    setOpen((v) => !v);
  };

  return (
    <section className={CARD} aria-labelledby="paycode-title">
      <h2 id="paycode-title" className={SECTION_TITLE}>
        Mi código para cobrar
      </h2>
      <p className="mt-1 text-sm text-ink/65">
        Pásaselo a tu empleador/a para que te registre y te pague.
      </p>
      <p className="dp-tnum mt-3 break-all rounded-2xl bg-bone px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">
        {address}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <CopyButton
          value={address}
          label="Copiar código"
          className={GHOST_BUTTON}
        />
        <button
          type="button"
          onClick={toggleQr}
          className={GHOST_BUTTON}
          aria-expanded={open}
        >
          {open ? "Ocultar QR" : "Mostrar QR"}
        </button>
      </div>
      {open && qr && (
        <div
          role="img"
          aria-label="Código QR con tu código para cobrar"
          className="mx-auto mt-4 w-56 rounded-2xl border border-mist bg-white p-2 [&>svg]:h-auto [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: qr }}
        />
      )}
    </section>
  );
}

function OffersSection({
  offers,
  busy,
  action,
  onAccept,
  onDecline,
}: {
  offers: EmploymentOffer[];
  busy: boolean;
  action: ActionState | null;
  onAccept: (employer: string) => void;
  onDecline: (employer: string) => void;
}) {
  return (
    <section
      className={`${CARD} border-coral/50`}
      aria-labelledby="offers-title"
    >
      <h2 id="offers-title" className={SECTION_TITLE}>
        {offers.length === 1
          ? "Tienes una oferta de trabajo"
          : `Tienes ${offers.length} ofertas de trabajo`}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink/70">
        Solo si la aceptas, esa persona puede pagarte por DomesticPay y sus
        pagos suman a tu historial. Si no la conoces, recházala.
      </p>
      <ul className="mt-4 divide-y divide-mist">
        {offers.map(({ employer, employment }) => (
          <li key={employer} className="py-4 first:pt-0 last:pb-0">
            <p className="text-sm font-semibold text-ink">
              Empleador/a{" "}
              <span className="dp-tnum font-mono" title={employer}>
                {shortAddress(employer)}
              </span>
            </p>
            {employment && (
              <p className="mt-1 text-sm text-ink/70">
                Sueldo de{" "}
                <span className="dp-tnum font-semibold text-ink">
                  {stroopsToUsdc(BigInt(employment.salary))} USDC
                </span>{" "}
                · {formatPeriod(employment.period_ledgers).toLowerCase()}
              </p>
            )}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onAccept(employer)}
                className={BIG_BUTTON}
              >
                Aceptar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onDecline(employer)}
                className={GHOST_BUTTON}
              >
                Rechazar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ActionFeedback state={action} kind="accept" />
      <ActionFeedback state={action} kind="decline" />
    </section>
  );
}

function EmptyState() {
  return (
    <section className={`${CARD} text-center`}>
      <Image
        src="/brand/mark.svg"
        alt=""
        width={56}
        height={40}
        className="mx-auto"
        unoptimized
      />
      <h2 className={`${SECTION_TITLE} mt-3`}>Todavía no tienes pagos</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/65">
        Pídele a tu empleador/a que te registre con tu código para cobrar. Con
        tu primer sueldo empieza tu historial.
      </p>
    </section>
  );
}

function advanceStatus(advance: Advance | null): "none" | "pending" | "active" {
  if (advance?.status.tag === "Requested") return "pending";
  if (advance?.status.tag === "Active") return "active";
  return "none";
}

function AdvanceSection({
  employers,
  busy,
  action,
  onRequest,
  onCancel,
}: {
  employers: EmployerLink[];
  busy: boolean;
  action: ActionState | null;
  onRequest: (employer: string, amount: bigint) => void;
  onCancel: (employer: string) => void;
}) {
  const active = employers.filter(
    (e) => e.employment?.active && e.employment.accepted,
  );
  const [selected, setSelected] = useState(active[0]?.employer ?? "");
  const [cents, setCents] = useState(0);
  const link = active.find((e) => e.employer === selected) ?? active[0];

  if (!link) {
    return (
      <section className={CARD}>
        <h2 className={SECTION_TITLE}>Pedir adelanto</h2>
        <p className="mt-2 text-sm text-ink/65">
          No tienes relaciones laborales activas en este momento.
        </p>
      </section>
    );
  }

  const status = advanceStatus(link.advance);
  const maxCents = Number(link.creditLimit / STROOPS_PER_CENT);
  const value = Math.min(cents, maxCents);
  const amount = BigInt(value) * STROOPS_PER_CENT;

  return (
    <section className={CARD} aria-labelledby="advance-title">
      <h2 id="advance-title" className={SECTION_TITLE}>
        Pedir adelanto
      </h2>
      <p className="mt-1 text-sm text-ink/65">
        Se descuenta solo de tu próximo sueldo. Sin intereses.
      </p>

      {active.length > 1 && (
        <label className="mt-4 block text-sm font-semibold text-ink">
          Empleador/a
          <select
            value={link.employer}
            onChange={(e) => {
              setSelected(e.target.value);
              setCents(0);
            }}
            className="mt-2 min-h-12 w-full rounded-2xl border border-ink/15 bg-white px-4 text-base"
          >
            {active.map((e) => (
              <option key={e.employer} value={e.employer}>
                {shortAddress(e.employer)}
              </option>
            ))}
          </select>
        </label>
      )}

      {status === "pending" && link.advance && (
        <div className="mt-4 rounded-2xl border border-warning/30 bg-warning/10 p-4">
          <p className="text-sm font-bold text-ink">
            Pediste <Amount stroops={BigInt(link.advance.amount)} />
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Tu empleador/a tiene que aprobarlo.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel(link.employer)}
            className={`${GHOST_BUTTON} mt-3 w-full`}
          >
            Cancelar pedido
          </button>
        </div>
      )}

      {status === "active" && link.advance && (
        <div className="mt-4 rounded-2xl border border-success/30 bg-success/10 p-4">
          <p className="text-sm font-bold text-ink">
            Te queda por devolver{" "}
            <Amount stroops={BigInt(link.advance.outstanding)} />
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Se descuenta solo cuando llegue tu próximo sueldo.
          </p>
        </div>
      )}

      {status === "none" &&
        (maxCents <= 0 ? (
          <p className="mt-4 rounded-2xl bg-bone p-4 text-sm text-ink/70">
            Todavía no puedes pedir un adelanto con este empleador/a. Se
            habilita a medida que recibes sueldos.
          </p>
        ) : (
          <div className="mt-5">
            <div className="flex items-baseline justify-between">
              <Amount
                stroops={amount}
                className="text-4xl font-black text-ink"
              />
              <span className="text-xs text-ink/55">
                Máximo <Amount stroops={link.creditLimit} />
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxCents}
              step={100}
              value={value}
              onChange={(e) => setCents(Number(e.target.value))}
              aria-label="Monto del adelanto"
              aria-valuetext={`${stroopsToUsdc(amount)} USDC`}
              className="mt-4 h-3 w-full cursor-pointer accent-coral"
            />
            <button
              type="button"
              disabled={busy || value <= 0}
              onClick={() => onRequest(link.employer, amount)}
              className={`${BIG_BUTTON} mt-5`}
            >
              {value > 0
                ? `Pedir ${stroopsToUsdc(amount)} USDC`
                : "Elige un monto"}
            </button>
          </div>
        ))}

      <ActionFeedback state={action} kind="advance" />
      <ActionFeedback state={action} kind="cancel" />
    </section>
  );
}

function SavingsSection({
  overview,
  busy,
  action,
  onRatio,
  onWithdraw,
}: {
  overview: WorkerOverview;
  busy: boolean;
  action: ActionState | null;
  onRatio: (bps: number) => void;
  onWithdraw: (amount: bigint) => void;
}) {
  const { config, ratioBps, vault } = overview;
  const [ratio, setRatio] = useState(ratioBps);
  const [withdrawText, setWithdrawText] = useState("");
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const submitWithdraw = () => {
    let amount: bigint;
    try {
      amount = usdcToStroops(withdrawText.replace(",", "."));
    } catch {
      setWithdrawError("Ingresa un monto válido.");
      return;
    }
    if (amount <= 0n || amount > vault) {
      setWithdrawError(`Puedes retirar hasta ${stroopsToUsdc(vault)} USDC.`);
      return;
    }
    setWithdrawError(null);
    onWithdraw(amount);
  };

  return (
    <section className={CARD} aria-labelledby="savings-title">
      <h2 id="savings-title" className={SECTION_TITLE}>
        Mi ahorro
      </h2>
      <p className="mt-1 text-sm text-ink/65">
        Elige qué parte de cada sueldo va a tu fondo de emergencia (después de
        descontar un adelanto, si tienes).
      </p>

      <div className="mt-5 flex items-baseline justify-between">
        <span className="dp-tnum text-4xl font-black text-ink">
          {formatBps(ratio)}
        </span>
        <span className="text-xs text-ink/55">
          Entre {formatBps(config.min_ratio_bps)} y{" "}
          {formatBps(config.max_ratio_bps)}
        </span>
      </div>
      <input
        type="range"
        min={config.min_ratio_bps}
        max={config.max_ratio_bps}
        step={100}
        value={ratio}
        onChange={(e) => setRatio(Number(e.target.value))}
        aria-label="Porcentaje para el fondo de emergencia"
        aria-valuetext={formatBps(ratio)}
        className="mt-4 h-3 w-full cursor-pointer accent-coral"
      />
      <button
        type="button"
        disabled={busy || ratio === ratioBps}
        onClick={() => onRatio(ratio)}
        className={`${DARK_BUTTON} mt-4`}
      >
        {ratio === ratioBps
          ? "Este es tu porcentaje actual"
          : `Guardar ${formatBps(ratio)}`}
      </button>
      <ActionFeedback state={action} kind="ratio" />

      <div className="mt-6 border-t border-mist pt-5">
        <p className="text-sm font-bold text-ink">
          Retirar para una emergencia
        </p>
        <p className="mt-1 text-sm text-ink/65">
          Tienes <Amount stroops={vault} className="font-bold text-ink" />{" "}
          guardados. Es tu dinero: lo puedes usar cuando lo necesites.
        </p>
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="withdraw-amount">
            Monto a retirar en USDC
          </label>
          <input
            id="withdraw-amount"
            inputMode="decimal"
            placeholder="0.00"
            value={withdrawText}
            onChange={(e) => setWithdrawText(e.target.value)}
            disabled={busy || vault <= 0n}
            className="dp-tnum min-h-12 w-full min-w-0 rounded-2xl border border-ink/15 bg-white px-4 text-base text-ink focus:border-coral focus:outline-none"
          />
          <button
            type="button"
            onClick={submitWithdraw}
            disabled={busy || vault <= 0n || !withdrawText.trim()}
            className={`${GHOST_BUTTON} min-h-12 shrink-0 px-5`}
          >
            Retirar
          </button>
        </div>
        {withdrawError && (
          <p role="alert" className="mt-2 text-sm font-semibold text-coral-ink">
            {withdrawError}
          </p>
        )}
        <ActionFeedback state={action} kind="withdraw" />
      </div>
    </section>
  );
}

function PaymentsSection({ history }: { history: PaymentRecord[] }) {
  return (
    <section className={CARD} aria-labelledby="payments-title">
      <h2 id="payments-title" className={SECTION_TITLE}>
        Mis pagos
      </h2>
      {history.length === 0 ? (
        <p className="mt-2 text-sm text-ink/65">
          Aquí vas a ver cada sueldo que recibas.
        </p>
      ) : (
        <AnimeReveal>
          <ol className="mt-4 space-y-3">
            {history.map((record) => (
              <li
                key={`${record.ledger}-${record.employer}`}
                data-anime=""
                className="rounded-2xl border border-mist p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-ink/70">
                    {formatDate(record)}
                  </p>
                  {record.counted ? (
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        record.on_time
                          ? "bg-success/15 text-success-ink"
                          : "bg-warning/15 text-ink"
                      }`}
                    >
                      {record.on_time ? "A tiempo" : "Tarde"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-mist px-2.5 py-1 text-[11px] font-bold text-ink/75">
                      Pago extra · no suma
                    </span>
                  )}
                </div>
                <p className="mt-1">
                  <Amount
                    stroops={BigInt(record.net)}
                    className="text-2xl font-extrabold text-ink"
                  />
                  <span className="ml-2 text-xs text-ink/55">recibiste</span>
                </p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <dt className="text-ink/55">Sueldo</dt>
                    <dd className="dp-tnum font-bold text-ink">
                      {stroopsToUsdc(BigInt(record.gross))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55">Fondo</dt>
                    <dd className="dp-tnum font-bold text-success-ink">
                      +{stroopsToUsdc(BigInt(record.emergency))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55">Adelanto</dt>
                    <dd className="dp-tnum font-bold text-ink">
                      {stroopsToUsdc(BigInt(record.repaid))}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </AnimeReveal>
      )}
    </section>
  );
}

function ShareSection({ address }: { address: string }) {
  const [url, setUrl] = useState(`/passport/${address}`);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setUrl(`${window.location.origin}/passport/${address}`);
      setCanShare(typeof navigator.share === "function");
    });
    return () => cancelAnimationFrame(id);
  }, [address]);

  return (
    <section
      className="rounded-3xl bg-ink p-6 text-bone"
      aria-labelledby="share-title"
    >
      <h2 id="share-title" className="text-lg font-extrabold tracking-tight">
        Compartir mi pasaporte
      </h2>
      <p className="mt-1 text-sm text-bone/70">
        Un banco, una tienda o un nuevo empleador/a puede verificar tu historial
        sin pedirte papeles.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {canShare ? (
          <button
            type="button"
            onClick={() =>
              void navigator
                .share({ title: "Mi pasaporte crediticio", url })
                .catch(() => undefined)
            }
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-4 text-sm font-bold text-ink"
          >
            Compartir
          </button>
        ) : (
          <CopyButton
            value={url}
            label="Copiar link"
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-4 text-sm font-bold text-ink"
          />
        )}
        <Link
          href={`/passport/${address}`}
          className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-bone/25 px-4 text-sm font-semibold text-bone hover:border-coral hover:text-coral"
        >
          Ver pasaporte
        </Link>
      </div>
    </section>
  );
}
