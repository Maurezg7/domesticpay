"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PaymentSplits } from "@/components/hero-scene/scene";
import { AnimeReveal } from "@/components/anime";
import {
  KineticMarquee,
  KineticText,
  RollLabel,
} from "@/components/kinetic-text";
import { SplitLayers, type SplitLayerItem } from "@/components/split-layers";
import { TiltCard } from "@/components/tilt-card";

const BENEFITS = [
  {
    title: "El sueldo se divide solo",
    description:
      "En un mismo pago se descuenta el adelanto pendiente, se guarda el ahorro de emergencia y el neto llega a la trabajadora.",
  },
  {
    title: "Adelantos sin intereses",
    description:
      "Parte del sueldo antes de cobrar, que se descuenta sola del próximo pago.",
  },
  {
    title: "Un historial que se puede demostrar",
    description:
      "Cada pago a tiempo suma a un pasaporte crediticio público que ella puede compartir con un banco o un nuevo empleador/a.",
  },
];

const SECTION_LINKS = [
  { href: "#como-funciona", label: "Cómo funciona" },
  { href: "#historial", label: "Tu historial" },
  { href: "#pasaporte", label: "Tu pasaporte" },
];

type Act = 1 | 2 | 3 | 4;

const ACT_NOTES: Record<Act, { badge: string; note: string }> = {
  1: {
    badge: "Credencial viva",
    note: "Crece sola desde el primer pago registrado.",
  },
  2: {
    badge: "Un pago, tres destinos",
    note: "Repago, ahorro y neto en la misma operación.",
  },
  3: {
    badge: "Cada pago suma",
    note: "Puntualidad, antigüedad, repago y ahorro alimentan el puntaje.",
  },
  4: {
    badge: "Verificación abierta",
    note: "Cualquiera puede verificarlo en segundos.",
  },
};

// The WebGL scene is the only three.js on the site: it loads after first paint,
// on large screens only, and never during server rendering.
const HeroScene = dynamic(() => import("@/components/hero-scene/HeroScene"), {
  ssr: false,
});

type SceneMode = "off" | "loading" | "on" | "fallback";

/** Same content either way; the scene only runs where it stays smooth. */
function canRunScene(): boolean {
  if (!window.matchMedia("(min-width: 1024px)").matches) return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return false;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return false;
  if ((nav.hardwareConcurrency ?? 8) <= 4) return false;
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

// Visual weights for the 3D streams only when the live read failed; the scene
// then shows no amounts at all.
const NEUTRAL_SPLITS: PaymentSplits = {
  repaidShare: 0.2,
  emergencyShare: 0.15,
  netShare: 0.65,
};

/** Real data read from the testnet contract by the server (see app/page.tsx). */
export type LandingDemo = {
  worker: string;
  readAt: number;
  score: number;
  tier: string;
  bars: { label: string; bps: number }[];
  payment: {
    gross: string;
    repaid: string;
    emergency: string;
    net: string;
    onTime: boolean;
    txHash: string;
    shares: PaymentSplits;
  };
  history: {
    deposits: number;
    onTime: number;
    advancesRepaid: number;
    totalIncome: string;
    vault: string;
  };
};

const bpsToPct = (bps: number) =>
  Math.round(Math.max(0, Math.min(10_000, bps)) / 100);

/** Bars are colored by meaning: green is money saved, bright bone a full component. */
function barTone(label: string, bps: number): string {
  if (label === "Ahorro") return "bg-success";
  return bps >= 10_000 ? "bg-bone" : "bg-bone/60";
}

const txUrl = (hash: string) =>
  `https://stellar.expert/explorer/testnet/tx/${hash}`;

const INLINE_LINK =
  "inline-flex min-h-11 items-center font-semibold underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral";

const LIVE_READ_FAILED =
  "No pudimos leer el contrato en este momento. Vuelve a intentarlo en un minuto.";

/** "Leído del contrato hace N min", computed in the browser to avoid hydration drift. */
function ReadStamp({ readAt }: { readAt: number }) {
  const [minutes, setMinutes] = useState<number | null>(null);
  useEffect(() => {
    const update = () =>
      setMinutes(Math.max(0, Math.round((Date.now() - readAt) / 60_000)));
    const first = window.setTimeout(update, 0);
    const id = window.setInterval(update, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [readAt]);
  if (minutes === null) return <>Datos reales · Stellar Testnet</>;
  return (
    <>
      Leído del contrato{" "}
      {minutes < 1 ? "hace instantes" : `hace ${minutes} min`}
    </>
  );
}

export function LandingStory({
  demo,
  demoWorker,
}: {
  demo: LandingDemo | null;
  demoWorker: string;
}) {
  const [activeAct, setActiveAct] = useState<Act>(1);
  const [sceneMode, setSceneMode] = useState<SceneMode>("off");
  const act1Ref = useRef<HTMLElement>(null);
  const act2Ref = useRef<HTMLElement>(null);
  const act3Ref = useRef<HTMLElement>(null);
  const act4Ref = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!canRunScene()) {
      const id = requestAnimationFrame(() => setSceneMode("fallback"));
      return () => cancelAnimationFrame(id);
    }
    const start = () => setSceneMode("loading");
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, []);

  const onSceneReady = useCallback(() => setSceneMode("on"), []);
  const onSceneFail = useCallback(() => setSceneMode("fallback"), []);

  useEffect(() => {
    const sections: Array<{ act: Act; el: HTMLElement | null }> = [
      { act: 1, el: act1Ref.current },
      { act: 2, el: act2Ref.current },
      { act: 3, el: act3Ref.current },
      { act: 4, el: act4Ref.current },
    ];

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const attr = Number((entry.target as HTMLElement).dataset.act);
          if (attr === 1 || attr === 2 || attr === 3 || attr === 4) {
            setActiveAct(attr);
          }
        }
      },
      { rootMargin: "-35% 0px -35% 0px", threshold: 0.05 },
    );

    for (const item of sections) {
      if (item.el) observer.observe(item.el);
    }

    return () => observer.disconnect();
  }, []);

  const actMeta = ACT_NOTES[activeAct];

  const splitLayers: SplitLayerItem[] = [
    {
      step: "01",
      title: "Repago del adelanto",
      amount: demo ? demo.payment.repaid : "—",
      detail:
        "Se descuenta solo si había un adelanto pendiente. Sin intereses.",
      tone: "ink",
    },
    {
      step: "02",
      title: "Fondo de emergencia",
      amount: demo ? demo.payment.emergency : "—",
      detail:
        "El porcentaje que eligió la trabajadora, sobre lo que queda después del repago.",
      tone: "money",
    },
    {
      step: "03",
      title: "Neto a la trabajadora",
      amount: demo ? demo.payment.net : "—",
      detail: "Llega en la misma operación.",
      tone: "bone",
    },
  ];

  return (
    <>
      <main className="grid flex-1 grid-cols-1 overflow-x-clip lg:grid-cols-[minmax(clamp(1.5rem,3.2vw,4.5rem),1fr)_minmax(0,72rem)_minmax(0,70rem)_minmax(clamp(1.5rem,3.2vw,4.5rem),1fr)]">
        {/* Full-bleed alternating section backgrounds */}
        <div
          aria-hidden="true"
          className="z-0 col-span-full row-start-1 row-span-2 bg-bone lg:row-span-1"
        />
        <div
          aria-hidden="true"
          className="z-0 col-span-full row-start-3 border-t border-mist bg-white lg:row-start-2"
        />
        <div
          aria-hidden="true"
          className="z-0 col-span-full row-start-4 border-t border-mist bg-bone lg:row-start-3"
        />
        <div
          aria-hidden="true"
          className="z-0 col-span-full row-start-5 bg-ink lg:row-start-4"
        />

        {/* 1 · The problem and the promise */}
        <section
          ref={act1Ref}
          data-act="1"
          data-scene-act="1"
          className="relative z-10 col-start-1 row-start-1 px-6 pb-10 pt-10 sm:pt-14 md:px-10 lg:col-start-2 lg:row-start-1 lg:px-0 lg:pb-24 lg:pr-10 lg:pt-16"
        >
          <KineticText
            as="h1"
            variant="rise"
            className="text-[clamp(2.5rem,4.6vw,5.75rem)] font-extrabold leading-[1] tracking-[-0.03em] text-ink"
            segments={[
              { text: "Del trabajo informal al " },
              {
                text: "historial crediticio verificable",
                className: "text-coral-ink",
              },
              { text: "." },
            ]}
          />

          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/75">
            Millones de trabajadoras del hogar cobran en efectivo y quedan fuera
            del sistema financiero. Con DomesticPay el sueldo se paga en USDC
            (dólares digitales) y cada pago se convierte en ahorro protegido,
            adelantos sin intereses y un historial que ella puede demostrar.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/employer"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-6 py-3 text-sm font-bold text-ink shadow-sm transition hover:bg-coral/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              <RollLabel>Soy empleador/a</RollLabel>
            </Link>
            <Link
              href="/worker"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-ink px-6 py-3 text-sm font-bold text-bone transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              <RollLabel>Soy trabajadora</RollLabel>
            </Link>
          </div>

          {/* Proof first: what a judge can verify right now. */}
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink/75">
            {demo ? (
              <>
                <span className="inline-block h-2 w-2 translate-y-[-1px] rounded-full bg-success align-middle" />{" "}
                Datos reales en Stellar Testnet: {demo.history.deposits} pagos,
                puntaje {demo.score}.{" "}
                <a
                  href={txUrl(demo.payment.txHash)}
                  target="_blank"
                  rel="noreferrer"
                  className={`${INLINE_LINK} text-ink decoration-coral`}
                >
                  Ver un pago en el explorador ↗
                </a>
              </>
            ) : (
              LIVE_READ_FAILED
            )}
          </p>

          <nav
            aria-label="Secciones"
            className="mt-6 flex flex-wrap gap-x-5 text-sm font-semibold text-ink/75"
          >
            {SECTION_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <ul
            aria-label="Beneficios principales"
            className="mt-8 divide-y divide-mist border-y border-mist"
          >
            {BENEFITS.map((benefit) => (
              <li key={benefit.title} className="py-5">
                <h2 className="text-base font-bold text-ink">
                  {benefit.title}
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink/75">
                  {benefit.description}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* Credential that travels with the scroll */}
        <aside
          aria-label="Vista previa del pasaporte crediticio"
          data-scene-stage=""
          data-scene={sceneMode}
          className="relative z-20 col-start-1 row-start-2 px-6 pb-16 pt-2 md:px-10 lg:col-span-2 lg:col-start-3 lg:row-span-4 lg:row-start-1 lg:p-0"
        >
          <div className="relative mx-auto max-w-md lg:sticky lg:top-16 lg:flex lg:h-[calc(100svh-4rem)] lg:max-w-none lg:items-center">
            {/* Poster while the scene loads (Blender render of the same mark). */}
            <div
              aria-hidden="true"
              className="dp-stage-poster pointer-events-none absolute inset-0 hidden items-center justify-center"
            >
              <Image
                src="/brand/mark-3d-960.webp"
                alt=""
                width={960}
                height={960}
                className="w-[62%] max-w-[30rem] mix-blend-multiply"
              />
            </div>
            {(sceneMode === "loading" || sceneMode === "on") && (
              <div className="dp-stage-scene absolute inset-0 hidden">
                <HeroScene
                  splits={demo?.payment.shares ?? NEUTRAL_SPLITS}
                  labels={
                    demo
                      ? {
                          repaid: demo.payment.repaid,
                          emergency: demo.payment.emergency,
                          net: demo.payment.net,
                        }
                      : null
                  }
                  onReady={onSceneReady}
                  onFail={onSceneFail}
                />
              </div>
            )}

            <div className="w-full lg:mx-auto lg:max-w-[35rem] lg:px-4">
              <div className="dp-stage-credential relative">
                {activeAct === 4 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-6 rounded-[2.5rem] bg-[radial-gradient(circle_at_50%_45%,rgba(232,113,90,0.24),rgba(250,247,242,0.06)_50%,transparent_75%)] transition-opacity duration-500"
                  />
                )}

                <div data-act={activeAct} className="dp-act-stage">
                  <TiltCard
                    maxTilt={9}
                    className="overflow-hidden rounded-3xl border border-bone/15 bg-gradient-to-br from-ink-soft via-ink to-[#091220] p-6 text-bone dp-shadow-card-ink sm:p-8"
                  >
                    <div className="flex items-start justify-between gap-4 border-b border-bone/10 pb-5 dp-z-14">
                      <div className="flex items-center gap-2.5">
                        <Image
                          src="/brand/mark-light.svg"
                          alt=""
                          aria-hidden="true"
                          width={28}
                          height={20}
                          unoptimized
                        />
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-bone/75">
                            Pasaporte crediticio
                          </p>
                          <p className="text-xs font-medium text-bone/70">
                            {demo ? (
                              <ReadStamp readAt={demo.readAt} />
                            ) : (
                              "Sin conexión con el contrato"
                            )}
                          </p>
                        </div>
                      </div>
                      <span className="whitespace-nowrap rounded-full border border-coral/50 bg-coral/15 px-3 py-1 text-[11px] font-semibold text-bone">
                        {actMeta.badge}
                      </span>
                    </div>

                    <div className="mt-6 flex items-end justify-between gap-4">
                      <div className="dp-z-36">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-bone/70">
                          Puntaje crediticio
                        </p>
                        <p className="dp-tnum mt-1 flex items-baseline gap-2">
                          <span className="text-6xl font-black leading-none tracking-[-0.03em] text-bone sm:text-7xl">
                            {demo ? demo.score : "—"}
                          </span>
                          <span className="text-sm font-semibold text-bone/70">
                            / 1000
                          </span>
                        </p>
                      </div>

                      <div className="dp-z-24 rounded-2xl border border-coral/45 bg-coral px-4 py-3 text-center text-ink">
                        <p className="text-[11px] font-bold uppercase tracking-wider">
                          Nivel
                        </p>
                        <p className="mt-0.5 text-3xl font-black leading-none">
                          {demo ? demo.tier : "—"}
                        </p>
                      </div>
                    </div>

                    {demo ? (
                      <div className="mt-7 border-t border-bone/10 pt-5 dp-z-14">
                        <div className="grid grid-cols-2 gap-x-5 gap-y-3">
                          {demo.bars.map((bar) => (
                            <div key={bar.label}>
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-bone/80">
                                  {bar.label}
                                </span>
                                <span className="dp-tnum font-semibold text-bone">
                                  {bpsToPct(bar.bps)}%
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-bone/10">
                                <div
                                  className={`h-full rounded-full ${barTone(bar.label, bar.bps)}`}
                                  style={{ width: `${bpsToPct(bar.bps)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <p className="mt-4 text-xs leading-relaxed text-bone/70">
                          Cada barra suma al puntaje (100% es el máximo).
                          Niveles de A (desde 800) a D; con menos de 2 pagos,
                          «Nueva».
                        </p>
                      </div>
                    ) : (
                      <p
                        role="status"
                        className="mt-7 border-t border-bone/10 pt-5 text-sm text-bone/80"
                      >
                        {LIVE_READ_FAILED}
                      </p>
                    )}

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 border-t border-bone/10 pt-3 text-xs text-bone/75 dp-z-14">
                      <p>{actMeta.note}</p>
                      <Link
                        href={`/passport/${demoWorker}`}
                        className={`${INLINE_LINK} text-bone decoration-coral`}
                      >
                        Ver pasaporte real →
                      </Link>
                    </div>
                  </TiltCard>
                </div>
              </div>

              {/* Worker phone notification: product evidence from the first frame. */}
              <div className="dp-stage-toast mt-4 flex items-center justify-between gap-3 rounded-2xl border border-mist bg-white px-4 py-3.5 text-ink dp-shadow-layered">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${demo ? "bg-success" : "bg-mist"}`}
                  />
                  <div>
                    <p className="text-xs font-bold text-ink">
                      {!demo
                        ? "Esperando datos del contrato"
                        : demo.payment.onTime
                          ? "Tu sueldo llegó a tiempo"
                          : "Tu sueldo llegó"}
                    </p>
                    <p className="text-xs text-ink/70">
                      Fondo de emergencia{" "}
                      <span className="dp-tnum font-semibold text-success-ink">
                        +{demo ? demo.payment.emergency : "—"} USDC
                      </span>
                    </p>
                  </div>
                </div>
                <span className="dp-tnum shrink-0 rounded-full bg-bone px-2.5 py-1 text-xs font-bold text-ink">
                  {demo ? demo.payment.net : "—"}{" "}
                  <span className="font-medium text-ink/70">USDC</span>
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* 2 · One payment, three destinations */}
        <section
          ref={act2Ref}
          id="como-funciona"
          data-act="2"
          data-scene-act="2"
          className="relative z-10 col-start-1 row-start-3 scroll-mt-20 px-6 py-16 md:px-10 lg:col-start-2 lg:row-start-2 lg:px-0 lg:py-24 lg:pr-10"
        >
          <KineticText
            variant="scrub"
            className="text-[clamp(2.1rem,4vw,4.75rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-ink"
            segments={[
              { text: "Un pago. Tres destinos. " },
              {
                text: "Todo en el mismo instante.",
                className: "text-coral-ink",
              },
            ]}
          />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/75">
            Cuando el empleador/a paga el sueldo, las reglas acordadas se
            cumplen juntas en una sola operación del contrato. Si una parte
            falla, no se mueve nada.
          </p>

          {/* With the 3D scene on, the streams already show the split: keep a ledger line only. */}
          <div className="dp-split-full">
            <SplitLayers
              className="mt-8"
              grossAmount={demo ? demo.payment.gross : "—"}
              subtitle={
                demo
                  ? "Sueldo real en testnet · una sola operación"
                  : "Datos en vivo no disponibles"
              }
              layers={splitLayers}
            />
          </div>
          {demo && (
            <p className="dp-split-ledger dp-tnum mt-8 hidden rounded-2xl border border-mist bg-bone px-5 py-4 text-base text-ink">
              <span className="font-bold">{demo.payment.gross} USDC</span> ={" "}
              {demo.payment.repaid} repago + {demo.payment.emergency} fondo +{" "}
              {demo.payment.net} neto
            </p>
          )}
          {demo && (
            <a
              href={txUrl(demo.payment.txHash)}
              target="_blank"
              rel="noreferrer"
              className={`${INLINE_LINK} mt-2 text-sm text-ink decoration-coral`}
            >
              Verifica este pago en stellar.expert ↗
            </a>
          )}

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-mist bg-bone p-5">
              <h3 className="text-sm font-bold text-ink">
                Para empleadores/as
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink/75">
                Registras a tu trabajadora, ves el desglose antes de confirmar y
                pagas desde un solo lugar.
              </p>
            </div>
            <div className="rounded-2xl border border-mist bg-bone p-5">
              <h3 className="text-sm font-bold text-ink">Para trabajadoras</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink/75">
                Eliges cuánto ahorrar para emergencias, pides adelantos sin
                intereses y compartes tu pasaporte. Por ahora el dinero llega en
                USDC a tu billetera; el retiro a pesos en efectivo todavía no
                está integrado.
              </p>
            </div>
          </div>
        </section>

        {/* 3 · Every payment is a brick */}
        <section
          ref={act3Ref}
          id="historial"
          data-act="3"
          data-scene-act="3"
          className="relative z-10 col-start-1 row-start-4 scroll-mt-20 px-6 py-16 md:px-10 lg:col-start-2 lg:row-start-3 lg:flex lg:min-h-[80svh] lg:flex-col lg:justify-center lg:px-0 lg:py-24 lg:pr-10"
        >
          <KineticText
            variant="drop"
            className="text-[clamp(2.1rem,4vw,4.75rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-ink"
            segments={[
              { text: "Cada pago es un " },
              { text: "ladrillo.", className: "text-coral-ink" },
            ]}
          />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/75">
            Cada sueldo queda registrado en el contrato con su fecha y su
            desglose. Nadie lo puede borrar ni inventar: pago a pago, construyes
            una casa que antes no existía en ningún banco.
          </p>

          {demo ? (
            <>
              <AnimeReveal>
                <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-mist bg-mist sm:grid-cols-4">
                  {[
                    {
                      label: "Pagos registrados",
                      value: String(demo.history.deposits),
                    },
                    {
                      label: "A tiempo",
                      value: `${demo.history.onTime} de ${demo.history.deposits}`,
                    },
                    {
                      label: "Adelantos devueltos",
                      value: String(demo.history.advancesRepaid),
                    },
                    {
                      label: "Fondo de emergencia",
                      value: `${demo.history.vault} USDC`,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      data-anime=""
                      className="bg-white p-4"
                    >
                      <dt className="text-xs font-semibold text-ink/70">
                        {item.label}
                      </dt>
                      <dd className="dp-tnum mt-1.5 text-lg font-bold text-ink">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </AnimeReveal>
              <p className="mt-3 text-xs text-ink/70">
                Trabajadora de demostración en Stellar Testnet ·{" "}
                {demo.history.totalIncome} USDC cobrados en total.
              </p>
            </>
          ) : (
            <p
              role="status"
              className="mt-8 rounded-2xl border border-mist bg-white p-4 text-sm text-ink/80"
            >
              {LIVE_READ_FAILED}
            </p>
          )}
        </section>

        {/* 4 · The passport */}
        <section
          ref={act4Ref}
          id="pasaporte"
          data-act="4"
          data-scene-act="4"
          className="relative z-10 col-start-1 row-start-5 scroll-mt-20 px-6 py-16 text-bone md:px-10 lg:col-start-2 lg:row-start-4 lg:flex lg:min-h-[90svh] lg:flex-col lg:justify-center lg:px-0 lg:py-24 lg:pr-10"
        >
          <KineticText
            variant="scrub"
            className="text-[clamp(2.1rem,4vw,4.75rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-bone"
            segments={[
              { text: "Tu historial te pertenece. " },
              { text: "Verificable por cualquiera.", className: "text-coral" },
            ]}
          />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-bone/80">
            Tu pasaporte se lee directamente del contrato público en Stellar. Un
            banco, una tienda o un nuevo empleador/a puede comprobar tu
            cumplimiento sin pedirte papeles ni intermediarios.
          </p>

          <ul className="mt-8 divide-y divide-bone/10 border-y border-bone/10 text-sm text-bone/85">
            <li className="py-3">
              Se abre con un link público, sin crear una cuenta.
            </li>
            <li className="py-3">Puntaje de 0 a 1000 y un nivel de A a D.</li>
            <li className="py-3">
              Cualquiera puede repetir la consulta al contrato y obtener lo
              mismo.
            </li>
          </ul>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href={`/passport/${demoWorker}`}
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-6 py-3 text-sm font-bold text-ink transition hover:bg-coral/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bone"
            >
              <RollLabel>Ver un pasaporte real →</RollLabel>
            </Link>
            <Link
              href="/worker"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-bone/25 px-6 py-3 text-sm font-semibold text-bone transition hover:border-bone/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              Abrir mi app de trabajadora
            </Link>
          </div>
        </section>
      </main>
      <KineticMarquee
        label="Sueldo, ahorro, adelanto, historial y pasaporte: del trabajo informal al historial crediticio verificable."
        rows={[
          ["Sueldo", "Ahorro", "Adelanto", "Historial", "Pasaporte"],
          ["Del trabajo informal", "al historial", "verificable"],
        ]}
      />
      {/* Closing ask: the employer acts first. */}
      <section
        aria-labelledby="cierre-titulo"
        className="bg-ink pb-20 pt-4 text-bone"
      >
        <div className="dp-shell flex flex-col gap-6 border-t border-bone/10 pt-12 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2
              id="cierre-titulo"
              className="text-[clamp(1.9rem,3.4vw,3.75rem)] font-extrabold leading-[1.05] tracking-[-0.025em]"
            >
              ¿Pagas a una trabajadora del hogar?
            </h2>
            <p className="mt-3 text-base leading-relaxed text-bone/80">
              Registra la relación, paga el primer sueldo y su historial empieza
              hoy. Ves el desglose exacto antes de confirmar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/employer"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-6 py-3 text-sm font-bold text-ink transition hover:bg-coral/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bone"
            >
              <RollLabel>Pagar el primer sueldo</RollLabel>
            </Link>
            <Link
              href="/worker"
              className={`${INLINE_LINK} text-sm text-bone decoration-coral`}
            >
              Soy trabajadora →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
