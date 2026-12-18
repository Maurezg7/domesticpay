import type { Metadata } from "next";
import Image from "next/image";
import { ScoreOrbit } from "@/components/score-orbit";
import Link from "next/link";
import type { CreditProfile } from "domesticpay";
import { AnimeReveal } from "@/components/anime";
import { CopyButton } from "@/components/copy-button";
import { CountUp } from "@/components/kinetic-text";
import { TiltCard } from "@/components/tilt-card";
import {
  CONTRACT_ID,
  EXPLORER_CONTRACT_URL,
  NETWORK,
  getCreditProfile,
  isValidStellarAddress,
} from "@/lib/contract";
import { contractErrorMessage } from "@/lib/errors";
import { bpsToPercent, formatBps, stroopsToUsdc } from "@/lib/format";
import { LEDGERS_PER_DAY } from "@/lib/format";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ address: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { address } = await params;
  return {
    title: `Credit passport · ${address.slice(0, 6)}…${address.slice(-4)} — DomesticPay`,
  };
}

const TIER_INFO: Record<
  string,
  { label: string; hint: string; badge: string }
> = {
  A: {
    label: "Tier A",
    hint: "Excellent history",
    badge: "border-coral/50 bg-coral text-ink",
  },
  B: {
    label: "Tier B",
    hint: "Very good history",
    badge: "border-bone/30 bg-bone text-ink",
  },
  C: {
    label: "Tier C",
    hint: "History on track",
    badge: "border-coral/40 bg-coral/20 text-bone",
  },
  D: {
    label: "Tier D",
    hint: "Early history",
    badge: "border-bone/25 bg-bone/10 text-bone",
  },
  NEW: {
    label: "New",
    hint: "Not enough history yet",
    badge: "border-bone/25 bg-ink-soft text-bone",
  },
};

type LoadResult =
  { ok: true; profile: CreditProfile } | { ok: false; error: string };

async function loadProfile(address: string): Promise<LoadResult> {
  if (!isValidStellarAddress(address)) {
    return {
      ok: false,
      error:
        "That address is not valid. It must start with G or C and be 56 characters long.",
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
  if (!Number.isFinite(millis) || millis <= 0) return "Date unavailable";
  const formatted = new Intl.DateTimeFormat("en-US", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(millis));
  return `${formatted} UTC`;
}

/** Ledgers to whole days: a unit change for display, not a score input. */
function tenureDetail(tenureLedgers: number): string {
  const days = Math.floor(tenureLedgers / LEDGERS_PER_DAY);
  if (days < 1) return "Less than a day since the first payment";
  return `${days} ${days === 1 ? "day" : "days"} since the first payment (maxes out at 180)`;
}

function buildBars(profile: CreditProfile) {
  const clampBps = (bps: number) =>
    Math.max(0, Math.min(10_000, Number.isFinite(bps) ? Math.round(bps) : 0));

  // All four components come straight from `get_credit_profile`: the client
  // never recomputes any part of the score.
  const paymentsWord = profile.total_deposits === 1 ? "payment" : "payments";

  return [
    {
      label: "Punctuality",
      detail: `${profile.on_time_deposits} of ${profile.total_deposits} ${paymentsWord} on time`,
      bps: clampBps(profile.punctuality_bps),
      color: "bg-ink",
    },
    {
      label: "Tenure",
      detail: tenureDetail(profile.tenure_ledgers),
      bps: clampBps(profile.tenure_bps),
      color: "bg-ink/45",
    },
    {
      label: "Repayment",
      detail:
        profile.advances_taken === 0
          ? "No advances taken"
          : `${profile.advances_repaid} of ${profile.advances_taken} advances repaid`,
      bps: clampBps(profile.repayment_bps),
      color: "bg-coral",
    },
    {
      label: "Savings",
      detail: `${stroopsToUsdc(profile.vault_balance)} USDC in the emergency fund`,
      bps: clampBps(profile.savings_bps),
      color: "bg-success",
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
          className="rounded-3xl border border-coral/40 bg-coral/10 p-8 dp-shadow-layered"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink">
            Credit passport
          </p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink">
            We could not show this passport
          </h1>
          <p className="mt-4 leading-relaxed text-ink/80">{result.error}</p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-ink/20 bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Back to home
          </Link>
        </div>
      </main>
    );
  }

  const { profile } = result;
  const tierKey =
    String(profile.tier).replace(/\0/g, "").trim().toUpperCase() || "NEW";
  const tier = TIER_INFO[tierKey] ?? {
    label: `Tier ${tierKey}`,
    hint: "Contract data",
    badge: "border-bone/25 bg-ink-soft text-bone",
  };
  const bars = buildBars(profile);
  const issuedAt = formatIssuedAt(profile.issued_at_timestamp);
  const shortAddress = `${address.slice(0, 6)}…${address.slice(-6)}`;
  const cliCommand = `stellar contract invoke --id ${CONTRACT_ID} --network ${NETWORK} -- get_credit_profile --worker ${address}`;

  return (
    <main className="flex-1 print:bg-white">
      {/* Dark Ink Showcase Stage for the 3D Credential */}
      <section className="relative bg-ink pb-16 pt-10 text-bone sm:pb-20 sm:pt-12 print:bg-white print:pb-6 print:pt-0 print:text-ink">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_20%,rgba(232,113,90,0.16),transparent_52%)] print:hidden"
        />

        <div className="dp-shell relative print:max-w-none print:px-0">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 print:hidden">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center text-sm font-medium text-bone/75 transition hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              ← Back to home
            </Link>
            <span className="rounded-full border border-bone/15 bg-ink-soft px-3.5 py-1.5 text-xs font-semibold text-bone/85">
              Public data · Stellar{" "}
              {NETWORK === "testnet" ? "Testnet" : NETWORK}
            </span>
          </div>

          <TiltCard
            introSpin
            maxTilt={10}
            className="overflow-hidden rounded-3xl border border-bone/15 bg-gradient-to-br from-ink-soft via-ink to-[#091220] text-bone dp-shadow-card-ink print:border-ink/30 print:bg-white print:bg-none print:text-ink print:shadow-none"
          >
            <div className="h-1.5 bg-gradient-to-r from-bone/40 via-coral to-coral/70 print:hidden" />

            <div className="p-6 sm:p-10">
              <header className="flex flex-wrap items-start justify-between gap-4 border-b border-bone/10 pb-6 print:border-ink/15 dp-z-14">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Image
                      src="/brand/mark-light.svg"
                      alt=""
                      aria-hidden="true"
                      width={28}
                      height={20}
                      unoptimized
                      className="print:hidden"
                    />
                    <Image
                      src="/brand/mark.svg"
                      alt=""
                      aria-hidden="true"
                      width={28}
                      height={20}
                      unoptimized
                      className="hidden print:block"
                    />
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-bone/70 print:text-ink/70">
                      DomesticPay · Credit passport
                    </p>
                  </div>
                  <h1 className="mt-2.5 text-3xl font-extrabold tracking-[-0.02em] text-bone sm:text-4xl print:text-ink">
                    Verifiable history
                  </h1>
                  <p
                    className="mt-2 font-mono text-xs text-bone/60 print:text-ink/60"
                    title={address}
                  >
                    Holder: {shortAddress}
                  </p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-bone/50 print:text-ink/50">
                    Score model
                  </p>
                  <p className="dp-tnum mt-1 text-sm font-semibold text-bone/85 print:text-ink">
                    Version {profile.version}
                  </p>
                </div>
              </header>

              <section
                aria-label="Credit score"
                className="grid gap-6 py-8 sm:grid-cols-[1fr_auto] sm:items-end lg:grid-cols-[auto_1fr_auto] lg:items-center"
              >
                <div className="dp-z-36">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-bone/60 print:text-ink/60">
                    Credit score
                  </p>
                  <p className="dp-tnum mt-2 flex items-baseline gap-2.5">
                    <span className="text-7xl font-black leading-none tracking-[-0.03em] text-bone drop-shadow-[0_8px_20px_rgba(0,0,0,0.35)] sm:text-8xl print:text-ink print:drop-shadow-none">
                      <CountUp value={profile.score} />
                    </span>
                    <span className="text-lg font-semibold text-bone/45 print:text-ink/50">
                      / 1000
                    </span>
                  </p>
                </div>
                <ScoreOrbit
                  score={profile.score}
                  pillars={bars}
                  className="dp-z-24 hidden lg:block print:hidden"
                />
                <div
                  className={`dp-z-24 rounded-2xl border px-6 py-4 text-center print:border-ink print:bg-bone print:text-ink ${tier.badge}`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em]">
                    {tier.label}
                  </p>
                  <p
                    className={`mt-1 font-black leading-none ${
                      tierKey.length > 1 ? "text-3xl" : "text-5xl"
                    }`}
                  >
                    {tierKey}
                  </p>
                  <p className="mt-2 text-xs font-medium opacity-90">
                    {tier.hint}
                  </p>
                </div>
              </section>

              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-bone/10 pt-4 text-xs text-bone/65 print:border-ink/15 print:text-ink/70 dp-z-14">
                <span>
                  Issued at ledger{" "}
                  <span className="dp-tnum font-mono font-semibold text-bone print:text-ink">
                    {profile.issued_at_ledger}
                  </span>
                </span>
                <span>{issuedAt}</span>
              </footer>
            </div>
          </TiltCard>
        </div>
      </section>

      {/* Bone Details & Verification Section */}
      <section className="bg-bone py-12 sm:py-16 print:bg-white print:py-6">
        <div className="dp-shell space-y-8 print:max-w-none print:px-0 xl:grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] xl:items-start xl:gap-8 xl:space-y-0">
          <article className="rounded-3xl border border-mist bg-white p-6 dp-shadow-layered sm:p-10 print:border-ink/20 print:shadow-none">
            <section aria-label="Score components">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/60">
                The four pillars
              </h2>
              <AnimeReveal
                mode="bars"
                className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2"
              >
                {bars.map((bar) => {
                  const percent = bpsToPercent(bar.bps);
                  return (
                    <div key={bar.label}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sm font-bold text-ink">
                          {bar.label}
                        </p>
                        <span className="dp-tnum text-sm font-bold text-ink/85">
                          {formatBps(bar.bps)}
                        </span>
                      </div>
                      <div
                        className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-mist"
                        role="progressbar"
                        aria-label={bar.label}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(percent)}
                      >
                        <div
                          data-anime=""
                          className={`h-full origin-left rounded-full ${bar.color}`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-ink/60">{bar.detail}</p>
                    </div>
                  );
                })}
              </AnimeReveal>
            </section>

            <section
              aria-label="Metrics"
              className="mt-10 border-t border-mist pt-8"
            >
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/60">
                History metrics
              </h2>
              <dl className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-2xl border border-mist bg-bone p-4">
                  <dt className="text-xs font-medium text-ink/60">
                    Total payments
                  </dt>
                  <dd className="dp-tnum mt-1 text-2xl font-bold text-ink">
                    {profile.total_deposits}
                  </dd>
                  <p className="mt-1 text-xs text-ink/60">
                    {profile.on_time_deposits} on time
                  </p>
                </div>
                <div className="rounded-2xl border border-mist bg-bone p-4">
                  <dt className="text-xs font-medium text-ink/60">
                    Average income
                  </dt>
                  <dd className="dp-tnum mt-1 flex items-baseline gap-1 text-xl font-bold leading-tight text-ink sm:text-2xl">
                    <span>{stroopsToUsdc(profile.avg_income)}</span>
                    <span className="text-xs font-semibold text-ink/50">
                      USDC
                    </span>
                  </dd>
                  <p className="mt-1 text-xs text-ink/60">per payment</p>
                </div>
                <div className="rounded-2xl border border-mist bg-bone p-4">
                  <dt className="text-xs font-medium text-ink/60">
                    Active employers
                  </dt>
                  <dd className="dp-tnum mt-1 text-2xl font-bold text-ink">
                    {profile.active_employers}
                  </dd>
                  <p className="mt-1 text-xs text-ink/60">
                    {profile.active_employers === 1
                      ? "active employment"
                      : "active employments"}
                  </p>
                </div>
                <div className="rounded-2xl border border-mist bg-bone p-4">
                  <dt className="text-xs font-medium text-ink/60">
                    Advances repaid
                  </dt>
                  <dd className="dp-tnum mt-1 text-2xl font-bold text-ink">
                    {profile.advances_repaid}
                  </dd>
                  <p className="mt-1 text-xs text-ink/60">
                    {profile.advances_taken > 0
                      ? `of ${profile.advances_taken} taken`
                      : "no advances taken"}
                  </p>
                </div>
              </dl>
            </section>
          </article>

          <section className="rounded-3xl border border-mist bg-white p-6 dp-shadow-layered sm:p-8 print:border-ink/20 print:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-ink">
                Verify it yourself
              </h2>
              <a
                href={EXPLORER_CONTRACT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-coral-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
              >
                View contract on stellar.expert ↗
              </a>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink/70">
              This passport is read straight from the public
              DomesticPay contract on Stellar{" "}
              {NETWORK === "testnet" ? "Testnet" : NETWORK}. No sign-in
              or connected account needed. The contract computes the score and
              the tier; this page only displays them.
            </p>

            <div className="mt-5 space-y-4 text-sm">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                  Contract
                </p>
                <code className="mt-1 block break-all rounded-xl border border-mist bg-bone px-3 py-2.5 font-mono text-xs text-ink">
                  {CONTRACT_ID}
                </code>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Function called
                  </p>
                  <code className="mt-1 block rounded-xl border border-mist bg-bone px-3 py-2.5 font-mono text-xs text-ink">
                    get_credit_profile
                  </code>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Worker address
                  </p>
                  <code className="mt-1 block break-all rounded-xl border border-mist bg-bone px-3 py-2.5 font-mono text-xs text-ink">
                    {address}
                  </code>
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/60">
                    Equivalent command
                  </p>
                  <CopyButton
                    value={cliCommand}
                    label="Copy command"
                    className="print:hidden"
                  />
                </div>
                <pre className="mt-2 overflow-x-auto rounded-xl bg-ink p-4 font-mono text-xs leading-relaxed text-bone">
                  <code>{cliCommand}</code>
                </pre>
              </div>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
