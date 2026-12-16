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
import { SplitLayers } from "@/components/split-layers";
import { TiltCard } from "@/components/tilt-card";

const DEMO_PASSPORT_ADDRESS =
  "GAKYEERF36KXYZ5V5NXF5NKEZ4CGPDWNBEYYZUTKRSSEJ5P5KQTALPFJ";

const PROBLEM_PILLARS = [
  {
    step: "01",
    title: "Sueldo dividido en un clic",
    description:
      "En un solo pago se descuenta tu adelanto pendiente, se guarda tu ahorro y el neto llega a tu cuenta.",
  },
  {
    step: "02",
    title: "Adelantos sin intereses",
    description:
      "Pide parte de tu sueldo antes de cobrar. Se descuenta automáticamente en tu próximo pago.",
  },
  {
    step: "03",
    title: "Pasaporte crediticio propio",
    description:
      "Cada pago a tiempo construye un historial público y verificable que puedes compartir donde quieras.",
  },
];

type Act = 1 | 2 | 3 | 4;

const ACT_NOTES: Record<Act, { badge: string; note: string }> = {
  1: {
    badge: "Acto 01 · Credencial viva",
    note: "Crece automáticamente desde el primer pago registrado.",
  },
  2: {
    badge: "Acto 02 · Un pago, tres destinos",
    note: "Repago, ahorro y neto en la misma transacción.",
  },
  3: {
    badge: "Acto 03 · Cada pago suma",
    note: "Puntualidad, ahorro y repago alimentan tu score sin papeleo.",
  },
  4: {
    badge: "Acto 04 · Verificación abierta",
    note: "Cualquier institución puede verificarlo en segundos.",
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

const DEFAULT_SPLITS: PaymentSplits = {
  repaidShare: 0.2,
  emergencyShare: 0.16,
  netShare: 0.64,
};

const BAR_TONES = ["bg-success", "bg-bone/75", "bg-coral", "bg-coral/70"];

/** Real data read from the testnet contract by the server (see app/page.tsx). */
export type LandingDemo = {
  worker: string;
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

export function LandingStory({ demo }: { demo: LandingDemo | null }) {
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

  return (
    <>
      <main className="grid flex-1 grid-cols-1 overflow-x-clip lg:grid-cols-[minmax(1.5rem,1fr)_minmax(0,37rem)_minmax(0,35rem)_minmax(1.5rem,1fr)]">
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

        {/* ACTO 1: El problema y la promesa */}
        <section
          ref={act1Ref}
          data-act="1"
          data-scene-act="1"
          className="relative z-10 col-start-1 row-start-1 px-6 pb-10 pt-12 sm:pt-16 lg:col-start-2 lg:row-start-1 lg:px-0 lg:pb-24 lg:pr-10 lg:pt-20"
        >
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24">
              <Image
                src="/brand/mark-3d-480.webp"
                alt="Símbolo 3D de DomesticPay"
                width={480}
                height={480}
                loading="eager"
                className="h-full w-full object-contain mix-blend-multiply sm:hidden"
              />
              <Image
                src="/brand/mark-3d-960.webp"
                alt="Símbolo 3D de DomesticPay"
                width={960}
                height={960}
                priority
                className="hidden h-full w-full object-contain mix-blend-multiply sm:block"
              />
            </div>
            <p className="inline-flex rounded-full border border-coral/35 bg-white/80 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-ink">
              Acto 01 · Sueldo claro, historial real
            </p>
          </div>

          <KineticText
            as="h1"
            variant="rise"
            className="mt-6 text-[clamp(2.75rem,5.4vw,4.75rem)] font-extrabold leading-[0.98] tracking-[-0.03em] text-ink"
            segments={[
              { text: "Del trabajo informal al " },
              {
                text: "historial crediticio verificable",
                className: "text-coral",
              },
              { text: "." },
            ]}
          />

          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70">
            Millones de trabajadoras del hogar cobran en efectivo y quedan fuera
            del sistema financiero. DomesticPay convierte cada pago de sueldo en
            ahorro protegido, adelantos sin intereses y crédito demostrable.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href="/employer"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-coral px-6 py-3 text-sm font-bold text-ink shadow-sm transition hover:bg-coral/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              <RollLabel>Soy empleador/a</RollLabel>
            </Link>
            <Link
              href="/worker"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-ink/20 bg-white px-6 py-3 text-sm font-semibold text-ink transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              <RollLabel>Soy trabajadora</RollLabel>
            </Link>
          </div>

          <ul
            aria-label="Beneficios principales"
            className="mt-14 divide-y divide-mist border-y border-mist"
          >
            {PROBLEM_PILLARS.map((pillar) => (
              <li
                key={pillar.step}
                className="grid gap-2 py-5 sm:grid-cols-[3.5rem_1fr]"
              >
                <span className="dp-tnum text-xs font-bold tracking-widest text-coral">
                  {pillar.step}
                </span>
                <div>
                  <h2 className="text-base font-bold text-ink">
                    {pillar.title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-ink/70">
                    {pillar.description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* CREDENCIAL QUE ACOMPAÑA EL SCROLL */}
        <aside
          aria-label="Vista previa del pasaporte crediticio"
          data-scene-stage=""
          data-scene={sceneMode}
          className="relative z-20 col-start-1 row-start-2 px-6 pb-16 pt-2 lg:col-span-2 lg:col-start-3 lg:row-span-4 lg:row-start-1 lg:p-0"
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
                  splits={demo?.payment.shares ?? DEFAULT_SPLITS}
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

            <div className="dp-stage-credential relative w-full lg:mx-auto lg:max-w-[35rem] lg:px-4">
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
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-bone/65">
                          Pasaporte crediticio
                        </p>
                        <p className="text-xs font-medium text-bone/45">
                          {demo
                            ? "Datos reales · Stellar Testnet"
                            : "Stellar Testnet"}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-coral/40 bg-coral/15 px-3 py-1 text-[11px] font-semibold text-coral">
                      {actMeta.badge}
                    </span>
                  </div>

                  <div className="mt-6 flex items-end justify-between gap-4">
                    <div className="dp-z-36">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-bone/55">
                        Score verificable
                      </p>
                      <p className="dp-tnum mt-1 flex items-baseline gap-2">
                        <span className="text-6xl font-black leading-none tracking-[-0.03em] text-bone sm:text-7xl">
                          {demo ? demo.score : "—"}
                        </span>
                        <span className="text-sm font-semibold text-bone/45">
                          / 1000
                        </span>
                      </p>
                    </div>

                    <div className="dp-z-24 rounded-2xl border border-coral/45 bg-coral px-4 py-3 text-center text-ink">
                      <p className="text-[10px] font-bold uppercase tracking-wider">
                        Nivel
                      </p>
                      <p className="mt-0.5 text-3xl font-black leading-none">
                        {demo ? demo.tier : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-7 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-bone/10 pt-5 dp-z-14">
                    {(demo?.bars ?? []).map((bar, i) => (
                      <div key={bar.label}>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-bone/75">
                            {bar.label}
                          </span>
                          <span className="dp-tnum font-semibold text-bone">
                            {bpsToPct(bar.bps)}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-bone/10">
                          <div
                            className={`h-full rounded-full ${BAR_TONES[i % BAR_TONES.length]}`}
                            style={{ width: `${bpsToPct(bar.bps)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-bone/10 pt-4 text-xs text-bone/65 dp-z-14">
                    <p>{actMeta.note}</p>
                    {demo && (
                      <Link
                        href={`/passport/${demo.worker}`}
                        className="font-semibold text-coral underline-offset-4 hover:underline"
                      >
                        Ver pasaporte real →
                      </Link>
                    )}
                  </div>
                </TiltCard>
              </div>

              {/* Mockup compacto del celular de la trabajadora */}
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-mist bg-white/95 px-4 py-3.5 text-ink dp-shadow-layered backdrop-blur-sm">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full bg-success"
                  />
                  <div>
                    <p className="text-xs font-bold text-ink">
                      {demo?.payment.onTime === false
                        ? "Tu sueldo llegó"
                        : "Tu sueldo llegó a tiempo"}
                    </p>
                    <p className="text-xs text-ink/60">
                      Fondo de emergencia +{demo ? demo.payment.emergency : "—"}{" "}
                      USDC
                    </p>
                  </div>
                </div>
                <span className="dp-tnum shrink-0 rounded-full bg-bone px-2.5 py-1 text-xs font-bold text-ink">
                  {demo ? demo.payment.net : "—"}{" "}
                  <span className="font-medium text-ink/50">USDC</span>
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* ACTO 2: El sueldo se divide en capas 3D */}
        <section
          ref={act2Ref}
          id="como-funciona"
          data-act="2"
          data-scene-act="2"
          className="relative z-10 col-start-1 row-start-3 px-6 py-16 lg:col-start-2 lg:row-start-2 lg:px-0 lg:py-24 lg:pr-10"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-coral">
            Acto 02 · Cómo funciona
          </p>
          <KineticText
            variant="scrub"
            className="mt-3 text-[clamp(2.1rem,4vw,3.35rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-ink"
            segments={[
              { text: "Un pago. Tres destinos. " },
              { text: "Todo en el mismo instante.", className: "text-coral" },
            ]}
          />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/70">
            Cuando el empleador paga el sueldo, las reglas acordadas se ejecutan
            juntas en una sola operación. Sin cálculos manuales ni
            transferencias olvidadas.
          </p>

          {demo ? (
            <>
              <SplitLayers
                className="mt-8"
                grossAmount={demo.payment.gross}
                subtitle="Sueldo real en testnet · 1 sola transacción"
                layers={[
                  {
                    step: "01",
                    title: "Repago del adelanto",
                    amount: demo.payment.repaid,
                    detail: "Se descuenta solo si pediste uno. Sin intereses.",
                    tone: "ink",
                  },
                  {
                    step: "02",
                    title: "Fondo de emergencia",
                    amount: demo.payment.emergency,
                    detail:
                      "El porcentaje que ella eligió, sobre lo que queda después del repago.",
                    tone: "coral",
                  },
                  {
                    step: "03",
                    title: "Neto a tu cuenta",
                    amount: demo.payment.net,
                    detail: "Llega en la misma transacción.",
                    tone: "bone",
                  },
                ]}
              />
              <a
                href={`https://stellar.expert/explorer/testnet/tx/${demo.payment.txHash}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-sm font-semibold text-coral underline-offset-4 hover:underline"
              >
                Verifica esta transacción en stellar.expert ↗
              </a>
            </>
          ) : (
            <SplitLayers className="mt-8" />
          )}

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-mist bg-bone p-5">
              <p className="text-sm font-bold text-ink">Para empleadores/as</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink/70">
                Registra a tu trabajadora, ves el desglose antes de confirmar y
                pagas desde un solo lugar.
              </p>
            </div>
            <div className="rounded-2xl border border-mist bg-bone p-5">
              <p className="text-sm font-bold text-ink">Para trabajadoras</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink/70">
                Elige cuánto ahorrar para emergencias, pide adelantos sin
                intereses y comparte tu pasaporte.
              </p>
            </div>
          </div>
        </section>

        {/* ACTO 3: Cada pago es un ladrillo */}
        <section
          ref={act3Ref}
          id="historial"
          data-act="3"
          data-scene-act="3"
          className="relative z-10 col-start-1 row-start-4 px-6 py-16 lg:col-start-2 lg:row-start-3 lg:flex lg:min-h-[100svh] lg:flex-col lg:justify-center lg:px-0 lg:py-28 lg:pr-10"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-coral">
            Acto 03 · El historial
          </p>
          <KineticText
            variant="drop"
            className="mt-3 text-[clamp(2.1rem,4vw,3.35rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-ink"
            segments={[
              { text: "Cada pago es un " },
              { text: "ladrillo.", className: "text-coral" },
            ]}
          />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/70">
            Cada sueldo queda registrado en el contrato con su fecha y su
            desglose. Nadie lo puede borrar ni inventar: pago a pago, se
            construye una casa que antes no existía en ningún banco.
          </p>

          {demo && (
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
                      <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink/55">
                        {item.label}
                      </dt>
                      <dd className="dp-tnum mt-1.5 text-lg font-bold text-ink">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </AnimeReveal>
              <p className="mt-3 text-xs text-ink/55">
                Trabajadora de demostración en Stellar Testnet ·{" "}
                {demo.history.totalIncome} USDC cobrados en total.
              </p>
            </>
          )}
        </section>

        {/* ACTO 4: El pasaporte en modo tinta oscuro */}
        <section
          ref={act4Ref}
          id="pasaporte"
          data-act="4"
          data-scene-act="4"
          className="relative z-10 col-start-1 row-start-5 px-6 py-16 text-bone lg:col-start-2 lg:row-start-4 lg:flex lg:min-h-[120svh] lg:flex-col lg:justify-center lg:px-0 lg:py-28 lg:pr-10"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-coral">
            Acto 04 · El pasaporte
          </p>
          <KineticText
            variant="scrub"
            className="mt-3 text-[clamp(2.1rem,4vw,3.35rem)] font-extrabold leading-[1.04] tracking-[-0.025em] text-bone"
            segments={[
              { text: "Tu historial te pertenece. " },
              { text: "Verificable por cualquiera.", className: "text-coral" },
            ]}
          />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-bone/75">
            El pasaporte lee los datos directamente del contrato público en
            Stellar. Un banco, una tienda o un nuevo empleador puede comprobar
            tu cumplimiento sin pedirte intermediarios.
          </p>

          <dl className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-bone/12 bg-ink-soft p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-bone/55">
                Acceso
              </dt>
              <dd className="mt-1.5 text-sm font-bold text-bone">
                Link público sin cuenta
              </dd>
            </div>
            <div className="rounded-2xl border border-bone/12 bg-ink-soft p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-bone/55">
                Escala
              </dt>
              <dd className="dp-tnum mt-1.5 text-sm font-bold text-bone">
                Score 0–1000 y Nivel
              </dd>
            </div>
            <div className="rounded-2xl border border-bone/12 bg-ink-soft p-4">
              <dt className="text-xs font-semibold uppercase tracking-wider text-bone/55">
                Respaldo
              </dt>
              <dd className="mt-1.5 text-sm font-bold text-bone">
                Verificable en Stellar
              </dd>
            </div>
          </dl>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link
              href={`/passport/${DEMO_PASSPORT_ADDRESS}`}
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-bone px-6 py-3 text-sm font-bold text-ink transition hover:bg-bone/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              <RollLabel>Ver pasaporte real en vivo →</RollLabel>
            </Link>
            <Link
              href="/worker"
              className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-bone/20 px-6 py-3 text-sm font-semibold text-bone transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
            >
              Ir a app trabajadora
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
    </>
  );
}
