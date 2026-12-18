"use client";

import Image from "next/image";
import { AppStage } from "@/components/app-stage";
import { BrandMark } from "@/components/brand-mark";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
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
import { PASSKEYS_CONFIGURED, isValidStellarAddress } from "@/lib/contract";
import { connectWallet, disconnectWallet, restoreWallet } from "@/lib/wallet";
import {
  connectPasskeyAccount,
  createPasskeyAccount,
  disconnectPasskeyAccount,
  passkeysSupported,
  restorePasskeyAccount,
} from "@/lib/passkey";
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
  type WorkerSession,
} from "@/lib/worker";

type ActionKind =
  "accept" | "decline" | "advance" | "cancel" | "ratio" | "withdraw";
type ActionState =
  | { kind: ActionKind; phase: "busy"; step: TxStep }
  | { kind: ActionKind; phase: "done"; title: string; hash: string }
  | { kind: ActionKind; phase: "error"; message: string };

type SignInKind = WorkerSession["kind"];
type SignInMethod = "create" | "passkey" | "wallet";

const STEP_LABEL: Record<SignInKind, Record<TxStep, string>> = {
  wallet: {
    preparing: "Preparing the operation…",
    signing: "Sign in your wallet…",
    sending: "Sending to the network…",
  },
  passkey: {
    preparing: "Preparing the operation…",
    signing: "Confirm with your fingerprint, face or screen lock…",
    sending: "Sending to the network. DomesticPay pays the fee…",
  },
};

/** How the signed-in worker signs; picks the step labels. */
const SignInKindContext = createContext<SignInKind>("wallet");

// The last sign-in method, so a reload restores the right session without asking.
const SIGN_IN_KEY = "domesticpay:worker-sign-in";

function rememberSignIn(kind: SignInKind | null): void {
  try {
    if (kind) localStorage.setItem(SIGN_IN_KEY, kind);
    else localStorage.removeItem(SIGN_IN_KEY);
  } catch {
    // Private mode: the worker signs in again next time.
  }
}

function lastSignIn(): SignInKind | null {
  try {
    const value = localStorage.getItem(SIGN_IN_KEY);
    return value === "passkey" || value === "wallet" ? value : null;
  } catch {
    return null;
  }
}

function asSession(kind: SignInKind) {
  return (address: string | null): WorkerSession | null =>
    address ? { kind, address } : null;
}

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
  return new Date(seconds * 1000).toLocaleDateString("en-US", {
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
  const labels = STEP_LABEL[useContext(SignInKindContext)];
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
        {labels[state.step]}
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
            View the operation on stellar.expert ↗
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
  const [session, setSession] = useState<WorkerSession | null>(null);
  const [restoring, setRestoring] = useState(true);
  const [passkeys, setPasskeys] = useState(false);
  const [connecting, setConnecting] = useState<SignInMethod | null>(null);
  const [passkeyCreated, setPasskeyCreated] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [overview, setOverview] = useState<WorkerOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [action, setAction] = useState<ActionState | null>(null);
  const sessionAddress = session?.address ?? null;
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
    const restore =
      lastSignIn() === "passkey"
        ? restorePasskeyAccount().then(asSession("passkey"))
        : restoreWallet().then(asSession("wallet"));
    void restore.then((restored) => {
      if (cancelled) return;
      setPasskeys(passkeysSupported());
      setRestoring(false);
      if (restored) {
        setSession(restored);
        void load(restored.address);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  // Keep balances fresh while the app is open (payments arrive from the employer).
  useEffect(() => {
    if (!sessionAddress) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible" && !busyRef.current)
        void load(sessionAddress);
    }, REFRESH_MS);
    return () => window.clearInterval(id);
  }, [sessionAddress, load]);

  const signIn = async (method: SignInMethod) => {
    setConnecting(method);
    setPasskeyCreated(false);
    setConnectError(null);
    try {
      const next: WorkerSession =
        method === "wallet"
          ? { kind: "wallet", address: await connectWallet() }
          : {
              kind: "passkey",
              address:
                method === "create"
                  ? await createPasskeyAccount(() => setPasskeyCreated(true))
                  : await connectPasskeyAccount(),
            };
      rememberSignIn(next.kind);
      setSession(next);
      await load(next.address);
    } catch (error) {
      setConnectError(actionErrorMessage(error));
    } finally {
      setConnecting(null);
    }
  };

  const onDisconnect = async () => {
    if (session?.kind === "passkey") await disconnectPasskeyAccount();
    else await disconnectWallet();
    rememberSignIn(null);
    setSession(null);
    setOverview(null);
    setAction(null);
  };

  const run = async (
    kind: ActionKind,
    title: string,
    fn: (onStep: (s: TxStep) => void) => Promise<{ hash: string }>,
  ) => {
    if (!sessionAddress) return;
    setAction({ kind, phase: "busy", step: "preparing" });
    try {
      const { hash } = await fn((step) =>
        setAction({ kind, phase: "busy", step }),
      );
      setAction({ kind, phase: "done", title, hash });
      await load(sessionAddress);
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

  if (!session) {
    return (
      <main className="dp-shell grid flex-1 items-center gap-8 py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] xl:gap-16">
        <SignInCard
          passkeys={passkeys}
          connecting={connecting}
          passkeyCreated={passkeyCreated}
          error={connectError}
          onSignIn={(method) => void signIn(method)}
        />
        <AppStage
          variant="wallet"
          className="hidden w-full max-w-[44rem] justify-self-center md:block lg:min-h-[38rem] 2xl:min-h-[42rem]"
        />
      </main>
    );
  }

  const address = session.address;
  return (
    <SignInKindContext.Provider value={session.kind}>
      <main className="dp-shell flex-1 pb-16 pt-6">
        <div className="flex items-center justify-between gap-3">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-ink/60">
            <span>
              Hi 👋{" "}
              <span className="dp-tnum text-ink">{shortAddress(address)}</span>
            </span>
            <span className="rounded-full border border-ink/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-ink/70">
              {session.kind === "passkey" ? "Passkey account" : "Freighter"}
            </span>
          </p>
          <button
            type="button"
            onClick={onDisconnect}
            className="text-sm font-semibold text-ink/60 underline-offset-4 hover:text-coral hover:underline"
          >
            Sign out
          </button>
        </div>

        {/* Answering the last offer removes its section, so its confirmation moves up here. */}
        {overview &&
          overview.offers.length === 0 &&
          (action?.kind === "accept" || action?.kind === "decline") && (
            <ActionFeedback state={action} kind={action.kind} />
          )}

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
              Try again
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

        {overview && <StatsBand overview={overview} />}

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
                      "You accepted the employment. From their next payment on, it counts toward your history.",
                      (s) => acceptEmployment(session, employer, s),
                    )
                  }
                  onDecline={(employer) =>
                    run("decline", "You declined the offer.", (s) =>
                      declineEmployment(session, employer, s),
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
                      "Request sent. Your employer needs to approve it.",
                      (s) => requestAdvance(session, employer, amount, s),
                    )
                  }
                  onCancel={(employer) =>
                    run("cancel", "You cancelled the advance request.", (s) =>
                      cancelAdvance(session, employer, s),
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
                    `From your next salary on, ${formatBps(bps)} is saved.`,
                    (s) => setEmergencyRatio(session, bps, s),
                  )
                }
                onWithdraw={(amount) =>
                  run(
                    "withdraw",
                    `You withdrew ${stroopsToUsdc(amount)} USDC to your account.`,
                    (s) => withdrawEmergency(session, amount, s),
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
    </SignInKindContext.Provider>
  );
}

function PasskeyIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    >
      <path d="M12 11.5v2.5a6.5 6.5 0 0 1-1.3 3.9" />
      <path d="M8.6 9.6a3.4 3.4 0 0 1 6.8 0V12a10 10 0 0 1-.8 3.9" />
      <path d="M5.8 8.6a6.6 6.6 0 0 1 12.4 1.6V12a13 13 0 0 1-.5 3.6" />
      <path d="M5.4 12.2v.8a9.4 9.4 0 0 1-1 4.2" />
      <path d="M7.4 4.6A9.3 9.3 0 0 1 20.6 10" />
    </svg>
  );
}

function SignInCard({
  passkeys,
  connecting,
  passkeyCreated,
  error,
  onSignIn,
}: {
  passkeys: boolean;
  connecting: SignInMethod | null;
  passkeyCreated: boolean;
  error: string | null;
  onSignIn: (method: SignInMethod) => void;
}) {
  const busy = connecting !== null;
  return (
    <div
      className={`${CARD} mx-auto w-full max-w-md text-center md:mx-0 md:justify-self-end`}
    >
      <Image
        src="/brand/mark-3d-480.webp"
        alt=""
        width={480}
        height={480}
        priority
        className="mx-auto h-28 w-28 mix-blend-multiply"
      />
      <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-ink">
        Your salary, your savings, your history.
      </h1>
      <p className="mt-3 text-base leading-relaxed text-ink/70">
        See what you earned, look after your emergency fund and request an
        interest-free advance when you need one.
      </p>
      {passkeys ? (
        <>
          <button
            type="button"
            onClick={() => onSignIn("create")}
            disabled={busy}
            className={`${BIG_BUTTON} mt-7`}
          >
            <PasskeyIcon />
            {connecting === "create"
              ? passkeyCreated
                ? "Setting up your account…"
                : "Creating your passkey…"
              : "Create my account"}
          </button>
          <button
            type="button"
            onClick={() => onSignIn("passkey")}
            disabled={busy}
            className={`${DARK_BUTTON} mt-3`}
          >
            {connecting === "passkey"
              ? "Waiting for your passkey…"
              : "I already have an account"}
          </button>
          <p className="mt-3 text-xs leading-relaxed text-ink/55">
            Your fingerprint, face or screen lock is your key: no seed phrase to
            write down. DomesticPay pays the network fees. Test network
            (testnet).
          </p>
          {connecting === "create" && passkeyCreated && (
            <p
              role="status"
              aria-live="polite"
              className="mt-3 text-sm font-semibold text-ink/70"
            >
              Passkey saved. Creating your account on Stellar, this takes a few
              seconds…
            </p>
          )}
          <div className="mt-6 border-t border-mist pt-4">
            <button
              type="button"
              onClick={() => onSignIn("wallet")}
              disabled={busy}
              className="min-h-11 text-sm font-semibold text-ink/65 underline-offset-4 hover:text-coral hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              {connecting === "wallet"
                ? "Connecting…"
                : "Use a Stellar wallet (Freighter) instead"}
            </button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onSignIn("wallet")}
            disabled={busy}
            className={`${BIG_BUTTON} mt-7`}
          >
            {connecting === "wallet" ? "Connecting…" : "Sign in with my wallet"}
          </button>
          <p className="mt-3 text-xs text-ink/55">
            Use Freighter on the test network (testnet).
            {PASSKEYS_CONFIGURED && " This browser cannot use passkeys."}
          </p>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-2xl border border-coral/40 bg-coral/10 px-4 py-3 text-sm text-ink"
        >
          {error}
        </p>
      )}
    </div>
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
      aria-label="Your credit passport"
      className="overflow-hidden rounded-3xl bg-gradient-to-br from-ink-soft via-ink to-[#091220] p-6 text-bone dp-shadow-card-ink"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-bone/60">
          Your score
        </p>
        <Link
          href={`/passport/${address}`}
          className="text-xs font-semibold text-coral underline-offset-4 hover:underline"
        >
          See my passport →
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
            Tier
          </p>
          <p className="text-2xl font-black leading-none">
            {isNew ? "New" : profile.tier}
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm text-bone/70">
        {isNew
          ? "Your score appears with your first recorded salary."
          : `${profile.on_time_deposits} of ${profile.total_deposits} payments on time.`}
      </p>
      {!isNew && (
        <ul aria-label="Score pillars" className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-bone/10 pt-4">
          {[
            { label: "Punctuality", bps: profile.punctuality_bps, tone: "bg-bone" },
            { label: "Tenure", bps: profile.tenure_bps, tone: "bg-bone/55" },
            { label: "Repayment", bps: profile.repayment_bps, tone: "bg-coral" },
            { label: "Savings", bps: profile.savings_bps, tone: "bg-success" },
          ].map((pillar) => {
            const pct = Math.round(Math.max(0, Math.min(10_000, Number(pillar.bps))) / 100);
            return (
              <li key={pillar.label}>
                <div className="flex items-center justify-between text-[11px] font-semibold text-bone/70">
                  <span>{pillar.label}</span>
                  <span className="dp-tnum text-bone">{pct}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bone/10">
                  <div className={`dp-pillar-fill h-full rounded-full ${pillar.tone}`} style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Wide screens: the history at a glance, every number read from get_credit_profile. */
function StatsBand({ overview }: { overview: WorkerOverview }) {
  const { profile } = overview;
  const stats = [
    {
      label: "Total earned",
      value: <Amount stroops={BigInt(profile.total_income)} className="text-ink" />,
      hint: `${profile.total_deposits} recorded ${profile.total_deposits === 1 ? "salary" : "salaries"}`,
    },
    {
      label: "Average salary",
      value: <Amount stroops={BigInt(profile.avg_income)} className="text-ink" />,
      hint: "per payment",
    },
    {
      label: "On time",
      value: `${profile.on_time_deposits} of ${profile.total_deposits}`,
      hint: "payments",
    },
    {
      label: "Advances repaid",
      value: `${profile.advances_repaid} of ${profile.advances_taken}`,
      hint: profile.advances_taken === 0 ? "none taken yet" : "interest-free",
    },
  ];
  return (
    <dl
      aria-label="Your history at a glance"
      className="mt-4 hidden gap-4 lg:grid lg:grid-cols-4"
    >
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="dp-stat-tile rounded-3xl border border-mist bg-white px-5 py-4 dp-shadow-layered"
        >
          <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/50">
            {stat.label}
          </dt>
          <dd className="dp-tnum mt-1.5 text-2xl font-extrabold text-ink">{stat.value}</dd>
          <dd className="mt-0.5 text-xs text-ink/55">{stat.hint}</dd>
        </div>
      ))}
    </dl>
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
    <section aria-label="Your balances" className="grid grid-cols-2 gap-3">
      <div className="rounded-3xl border border-mist bg-white p-4">
        <p className="text-xs font-semibold text-ink/60">Available</p>
        <LiveAmount stroops={overview.wallet} />
        <p className="mt-1 text-[11px] text-ink/50">In your account</p>
      </div>
      <FundTile
        className="rounded-3xl border border-success/30 bg-success/10 p-4"
        stroops={overview.vault}
        title={
          <p className="text-xs font-semibold text-ink/70">
            Emergency fund
          </p>
        }
        footer={
          <p className="mt-1 text-[11px] text-ink/60">
            You save {formatBps(overview.ratioBps)} of every salary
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
        My pay code
      </h2>
      <p className="mt-1 text-sm text-ink/65">
        Share it with your employer so they can register and pay you.
      </p>
      <p className="dp-tnum mt-3 break-all rounded-2xl bg-bone px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">
        {address}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <CopyButton
          value={address}
          label="Copy code"
          className={GHOST_BUTTON}
        />
        <button
          type="button"
          onClick={toggleQr}
          className={GHOST_BUTTON}
          aria-expanded={open}
        >
          {open ? "Hide QR" : "Show QR"}
        </button>
      </div>
      {open && qr && (
        <div
          role="img"
          aria-label="QR code with your pay code"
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
          ? "You have a job offer"
          : `You have ${offers.length} job offers`}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-ink/70">
        Only if you accept can this person pay you through DomesticPay and have
        their payments count toward your history. If you do not know them, decline.
      </p>
      <ul className="mt-4 divide-y divide-mist">
        {offers.map(({ employer, employment }) => (
          <li key={employer} className="py-4 first:pt-0 last:pb-0">
            <p className="text-sm font-semibold text-ink">
              Employer{" "}
              <span className="dp-tnum font-mono" title={employer}>
                {shortAddress(employer)}
              </span>
            </p>
            {employment && (
              <p className="mt-1 text-sm text-ink/70">
                Salary of{" "}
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
                Accept
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => onDecline(employer)}
                className={GHOST_BUTTON}
              >
                Decline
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
      <BrandMark width={56} className="mx-auto text-ink" />
      <h2 className={`${SECTION_TITLE} mt-3`}>No payments yet</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/65">
        Ask your employer to register you with your pay code. Your history
        starts with your first salary.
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
        <h2 className={SECTION_TITLE}>Request an advance</h2>
        <p className="mt-2 text-sm text-ink/65">
          You have no active employments right now.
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
        Request an advance
      </h2>
      <p className="mt-1 text-sm text-ink/65">
        Deducted automatically from your next salary. No interest.
      </p>

      {active.length > 1 && (
        <label className="mt-4 block text-sm font-semibold text-ink">
          Employer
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
            You requested <Amount stroops={BigInt(link.advance.amount)} />
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Your employer needs to approve it.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => onCancel(link.employer)}
            className={`${GHOST_BUTTON} mt-3 w-full`}
          >
            Cancel request
          </button>
        </div>
      )}

      {status === "active" && link.advance && (
        <div className="mt-4 rounded-2xl border border-success/30 bg-success/10 p-4">
          <p className="text-sm font-bold text-ink">
            Left to repay{" "}
            <Amount stroops={BigInt(link.advance.outstanding)} />
          </p>
          <p className="mt-1 text-sm text-ink/70">
            Deducted automatically when your next salary arrives.
          </p>
        </div>
      )}

      {status === "none" &&
        (maxCents <= 0 ? (
          <p className="mt-4 rounded-2xl bg-bone p-4 text-sm text-ink/70">
            You cannot request an advance with this employer yet. It
            unlocks as you receive salaries.
          </p>
        ) : (
          <div className="mt-5">
            <div className="flex items-baseline justify-between">
              <Amount
                stroops={amount}
                className="text-4xl font-black text-ink"
              />
              <span className="text-xs text-ink/55">
                Up to <Amount stroops={link.creditLimit} />
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxCents}
              step={100}
              value={value}
              onChange={(e) => setCents(Number(e.target.value))}
              aria-label="Advance amount"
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
                ? `Request ${stroopsToUsdc(amount)} USDC`
                : "Choose an amount"}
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
      setWithdrawError("Enter a valid amount.");
      return;
    }
    if (amount <= 0n || amount > vault) {
      setWithdrawError(`You can withdraw up to ${stroopsToUsdc(vault)} USDC.`);
      return;
    }
    setWithdrawError(null);
    onWithdraw(amount);
  };

  return (
    <section className={CARD} aria-labelledby="savings-title">
      <h2 id="savings-title" className={SECTION_TITLE}>
        My savings
      </h2>
      <p className="mt-1 text-sm text-ink/65">
        Choose how much of each salary goes to your emergency fund (after
        any advance is repaid).
      </p>

      <div className="mt-5 flex items-baseline justify-between">
        <span className="dp-tnum text-4xl font-black text-ink">
          {formatBps(ratio)}
        </span>
        <span className="text-xs text-ink/55">
          Between {formatBps(config.min_ratio_bps)} and{" "}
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
        aria-label="Emergency fund percentage"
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
          ? "This is your current percentage"
          : `Save ${formatBps(ratio)}`}
      </button>
      <ActionFeedback state={action} kind="ratio" />

      <div className="mt-6 border-t border-mist pt-5">
        <p className="text-sm font-bold text-ink">
          Withdraw for an emergency
        </p>
        <p className="mt-1 text-sm text-ink/65">
          You have <Amount stroops={vault} className="font-bold text-ink" />{" "}
          saved. It is your money: use it whenever you need it.
        </p>
        <div className="mt-3 flex gap-2">
          <label className="sr-only" htmlFor="withdraw-amount">
            Amount to withdraw in USDC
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
            Withdraw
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
        My payments
      </h2>
      {history.length === 0 ? (
        <p className="mt-2 text-sm text-ink/65">
          Every salary you receive will show up here.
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
                      {record.on_time ? "On time" : "Late"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-mist px-2.5 py-1 text-[11px] font-bold text-ink/75">
                      Extra payment · not counted
                    </span>
                  )}
                </div>
                <p className="mt-1">
                  <Amount
                    stroops={BigInt(record.net)}
                    className="text-2xl font-extrabold text-ink"
                  />
                  <span className="ml-2 text-xs text-ink/55">received</span>
                </p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <dt className="text-ink/55">Salary</dt>
                    <dd className="dp-tnum font-bold text-ink">
                      {stroopsToUsdc(BigInt(record.gross))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55">Fund</dt>
                    <dd className="dp-tnum font-bold text-success-ink">
                      +{stroopsToUsdc(BigInt(record.emergency))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink/55">Advance</dt>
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
        Share my passport
      </h2>
      <p className="mt-1 text-sm text-bone/70">
        A bank, a store or a new employer can verify your history
        without asking you for paperwork.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {canShare ? (
          <button
            type="button"
            onClick={() =>
              void navigator
                .share({ title: "My credit passport", url })
                .catch(() => undefined)
            }
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-4 text-sm font-bold text-ink"
          >
            Share
          </button>
        ) : (
          <CopyButton
            value={url}
            label="Copy link"
            className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-4 text-sm font-bold text-ink"
          />
        )}
        <Link
          href={`/passport/${address}`}
          className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-bone/25 px-4 text-sm font-semibold text-bone hover:border-coral hover:text-coral"
        >
          View passport
        </Link>
      </div>
    </section>
  );
}
