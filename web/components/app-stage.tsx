"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { BrandMark } from "@/components/brand-mark";

// Decorative CSS-3D stages that fill the empty side of the app screens on tablets
// and large monitors. They are illustrations, not data: they never show amounts,
// so nothing here can be mistaken for a contract result (golden rule 1).

type Variant = "payroll" | "wallet";

function usePointerTilt(ref: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !window.matchMedia("(pointer: fine)").matches;
    if (still) return;

    let frame = 0;
    let px = 0;
    let py = 0;
    const apply = () => {
      frame = 0;
      el.style.setProperty("--px", px.toFixed(3));
      el.style.setProperty("--py", py.toFixed(3));
    };
    const onMove = (event: PointerEvent) => {
      px = (event.clientX / window.innerWidth) * 2 - 1;
      py = (event.clientY / window.innerHeight) * 2 - 1;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref]);
}

function Layer({
  z,
  x = 0,
  y = 0,
  r = 0,
  delay = 0,
  className = "",
  children,
}: {
  z: number;
  x?: number;
  y?: number;
  r?: number;
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`dp-stage-layer ${className}`}
      style={
        {
          "--z": `${z}px`,
          "--x": `${x}%`,
          "--y": `${y}%`,
          "--r": `${r}deg`,
          "--delay": `${delay}s`,
        } as CSSProperties
      }
    >
      {children}
    </div>
  );
}

function Coin({ tone, size, label }: { tone: "coral" | "green" | "blue"; size: number; label?: string }) {
  return (
    <span
      className={`dp-coin dp-coin-${tone}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {label}
    </span>
  );
}

function Bar({ w, tone }: { w: string; tone: string }) {
  return <span className={`block h-2 rounded-full ${tone}`} style={{ width: w }} />;
}

function PayrollScene() {
  return (
    <>
      {/* Back plate: the salary that is about to split. */}
      <Layer z={-60} x={-4} y={-6} r={-2} delay={0} className="w-[78%]">
        <div className="rounded-[1.75rem] bg-ink p-6 text-bone shadow-[0_40px_80px_-30px_rgba(11,22,38,0.65)]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-bone/60">
              Salary · one operation
            </span>
            <BrandMark width={30} className="text-bone" />
          </div>
          <div className="mt-6 space-y-2.5">
            <Bar w="72%" tone="bg-bone/80" />
            <Bar w="46%" tone="bg-bone/35" />
          </div>
          <div className="mt-6 flex items-center gap-2 text-[11px] font-semibold text-bone/60">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Signed once · settles in seconds
          </div>
        </div>
      </Layer>

      {/* The three destinations, fanned forward in depth. */}
      <Layer z={40} x={10} y={30} r={-1} delay={0.6} className="w-[70%]">
        <div className="dp-stage-card flex items-center gap-3 border-ink/10 bg-ink-soft text-bone">
          <span className="dp-stage-step bg-bone/15">1</span>
          <div className="flex-1">
            <p className="text-sm font-bold">Advance repaid</p>
            <div className="mt-2">
              <Bar w="38%" tone="bg-bone/50" />
            </div>
          </div>
        </div>
      </Layer>
      <Layer z={110} x={18} y={50} r={1} delay={1.2} className="w-[70%]">
        <div className="dp-stage-card flex items-center gap-3 border-success/40 bg-success text-ink">
          <span className="dp-stage-step bg-bone/80">2</span>
          <div className="flex-1">
            <p className="text-sm font-bold">Emergency fund</p>
            <div className="mt-2">
              <Bar w="30%" tone="bg-ink/35" />
            </div>
          </div>
        </div>
      </Layer>
      <Layer z={180} x={26} y={70} r={2} delay={1.8} className="w-[70%]">
        <div className="dp-stage-card flex items-center gap-3 border-mist bg-white text-ink">
          <span className="dp-stage-step bg-success/15 text-success-ink">3</span>
          <div className="flex-1">
            <p className="text-sm font-bold">Net to the worker</p>
            <div className="mt-2">
              <Bar w="82%" tone="bg-ink/20" />
            </div>
          </div>
          <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-bold text-success-ink">
            ✓
          </span>
        </div>
      </Layer>

      {/* Floating coins and the on-chain receipt chip. */}
      <Layer z={240} x={78} y={8} delay={0.3} className="w-auto">
        <Coin tone="blue" size={58} label="$" />
      </Layer>
      <Layer z={150} x={86} y={46} delay={1.5} className="w-auto">
        <Coin tone="green" size={36} />
      </Layer>
      <Layer z={60} x={-6} y={74} delay={2.1} className="w-auto">
        <Coin tone="coral" size={28} />
      </Layer>
      <Layer z={220} x={2} y={-2} delay={0.9} className="w-auto">
        <span className="dp-stage-chip">
          <span className="h-2 w-2 rounded-full bg-success" /> Repaid + saved + net = gross
        </span>
      </Layer>
    </>
  );
}

function WalletScene() {
  return (
    <>
      {/* The phone. */}
      <Layer z={0} x={18} y={-4} r={-3} delay={0} className="w-[58%]">
        <div className="rounded-[2.4rem] border-[7px] border-ink bg-bone p-4 shadow-[0_50px_90px_-35px_rgba(11,22,38,0.7)]">
          <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-ink/15" />
          <div className="flex items-center justify-between text-[11px] font-semibold text-ink/60">
            <span>Hi 👋</span>
            <BrandMark width={22} className="text-ink" />
          </div>
          <div className="mt-3 rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink/50">
              Your score
            </p>
            <svg viewBox="0 0 120 64" className="mt-2 w-full" aria-hidden="true">
              <path d="M10 60 A50 50 0 0 1 110 60" fill="none" stroke="#e9e4da" strokeWidth="10" strokeLinecap="round" />
              <path d="M10 60 A50 50 0 0 1 96 28" fill="none" stroke="#0b1626" strokeWidth="10" strokeLinecap="round" className="dp-stage-arc" />
              <circle cx="96" cy="28" r="6" fill="#f0603f" />
            </svg>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <p className="text-[10px] font-semibold text-ink/55">Available</p>
              <div className="mt-2"><Bar w="80%" tone="bg-ink/70" /></div>
            </div>
            <div className="rounded-2xl border border-success/30 bg-white p-3 shadow-sm">
              <p className="text-[10px] font-semibold text-ink/55">Emergency fund</p>
              <div className="mt-2"><Bar w="55%" tone="bg-success" /></div>
            </div>
          </div>
          <div className="mt-3 space-y-2 rounded-2xl bg-white p-3 shadow-sm">
            <Bar w="90%" tone="bg-ink/10" />
            <Bar w="70%" tone="bg-ink/10" />
            <Bar w="80%" tone="bg-ink/10" />
          </div>
        </div>
      </Layer>

      {/* What leaves the phone: a payday toast, the passport, the savings jar. */}
      <Layer z={170} x={-4} y={20} r={-4} delay={0.7} className="w-[56%]">
        <div className="dp-stage-card flex items-center gap-3 border-mist bg-white text-ink">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-success text-sm font-black text-ink">
            ↓
          </span>
          <div className="flex-1">
            <p className="text-sm font-bold">Your salary arrived</p>
            <p className="text-[11px] font-semibold text-success-ink">On time · counted</p>
          </div>
        </div>
      </Layer>
      <Layer z={120} x={50} y={66} r={5} delay={1.4} className="w-[50%]">
        <div className="dp-stage-card border-ink/10 bg-ink text-bone">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-bone/60">
              Credit passport
            </span>
            <span className="rounded-full bg-success/20 px-2 py-0.5 text-[10px] font-bold text-success">
              Verifiable
            </span>
          </div>
          <div className="mt-3 flex gap-1.5">
            <span className="h-6 flex-1 rounded-md bg-bone/90" />
            <span className="h-6 flex-1 rounded-md bg-bone/60" />
            <span className="h-6 flex-1 rounded-md bg-coral" />
            <span className="h-6 flex-1 rounded-md bg-success" />
          </div>
        </div>
      </Layer>
      <Layer z={230} x={4} y={70} delay={2} className="w-auto">
        <Coin tone="green" size={46} label="$" />
      </Layer>
      <Layer z={200} x={84} y={6} delay={0.4} className="w-auto">
        <Coin tone="blue" size={40} label="$" />
      </Layer>
      <Layer z={60} x={88} y={40} delay={1.1} className="w-auto">
        <Coin tone="coral" size={24} />
      </Layer>
    </>
  );
}

export function AppStage({
  variant,
  className = "",
}: {
  variant: Variant;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  usePointerTilt(ref);

  return (
    <div ref={ref} aria-hidden="true" className={`dp-stage ${className}`}>
      <div className="dp-stage-glow" />
      <div className="dp-stage-rig">
        <div className="dp-stage-float">
          {variant === "payroll" ? <PayrollScene /> : <WalletScene />}
        </div>
      </div>
      <div className="dp-stage-floor" />
    </div>
  );
}
