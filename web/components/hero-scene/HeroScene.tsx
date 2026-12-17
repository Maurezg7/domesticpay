"use client";

import { useEffect, useRef } from "react";
import { createHeroScene, type PaymentSplits, type SceneAnchor } from "./scene";
import { clamp01 } from "./timeline";

/** Timeline range (0..1) covered by each HTML section marked with data-scene-act. */
const ACT_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0, 0.24],
  [0.24, 0.54],
  [0.54, 0.8],
  [0.8, 1],
];

export type SceneLabels = { repaid: string; emergency: string; net: string };

type Props = {
  splits: PaymentSplits;
  /** Real amounts of the demo payment, pinned next to each stream. */
  labels: SceneLabels | null;
  onReady: () => void;
  onFail: () => void;
};

/**
 * Maps native scroll to the scene timeline. Each section drives its own act, so
 * the 3D story stays in step with the text whatever the section heights are.
 */
function readScrollProgress(sections: HTMLElement[]): number {
  if (sections.length === 0) return 0;
  const center = window.innerHeight * 0.5;
  for (let k = sections.length - 1; k >= 0; k--) {
    const rect = sections[k].getBoundingClientRect();
    if (rect.top > center && k > 0) continue;
    let f = (center - rect.top) / Math.max(1, rect.height);
    if (k === 0) {
      // Start at 0 with the page at the top, wherever the section begins.
      const atRest =
        (center - (rect.top + window.scrollY)) / Math.max(1, rect.height);
      f = atRest < 1 ? (f - atRest) / (1 - atRest) : f;
    }
    if (k === sections.length - 1) f /= 0.55; // finish the hand-off while the section is in view
    const [from, to] = ACT_RANGES[Math.min(k, ACT_RANGES.length - 1)];
    return from + clamp01(f) * (to - from);
  }
  return 0;
}

export default function HeroScene({ splits, labels, onReady, onFail }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const repaidRef = useRef<HTMLDivElement>(null);
  const emergencyRef = useRef<HTMLDivElement>(null);
  const netRef = useRef<HTMLDivElement>(null);
  // The parent passes stable callbacks (useCallback); keep the first ones.
  const callbacks = useRef({ onReady, onFail });
  const initialSplits = useRef(splits);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = canvas.closest<HTMLElement>("[data-scene-stage]");

    let controller: ReturnType<typeof createHeroScene>;
    try {
      controller = createHeroScene(canvas, initialSplits.current);
    } catch {
      callbacks.current.onFail();
      return;
    }

    const sections = Array.from(
      document.querySelectorAll<HTMLElement>("[data-scene-act]"),
    );
    const pins: Array<
      [
        HTMLDivElement | null,
        keyof ReturnType<typeof controller.update>["anchors"],
      ]
    > = [
      [repaidRef.current, "repaid"],
      [emergencyRef.current, "emergency"],
      [netRef.current, "net"],
    ];
    const placePin = (el: HTMLDivElement | null, a: SceneAnchor) => {
      if (!el) return;
      el.style.opacity = a.opacity.toFixed(3);
      el.style.transform = `translate3d(${a.x.toFixed(1)}px, ${a.y.toFixed(1)}px, 0) translate(-50%, 14px)`;
    };

    const resize = () =>
      controller.resize(canvas.clientWidth, canvas.clientHeight);
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    const onPointer = (e: PointerEvent) => {
      controller.setPointer(
        (e.clientX / window.innerWidth) * 2 - 1,
        (e.clientY / window.innerHeight) * 2 - 1,
      );
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    let progress = readScrollProgress(sections);
    let last = performance.now();
    let elapsed = 0;
    let frame = 0;
    let running = false;
    let visible = true;
    let readySent = false;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      elapsed += dt;
      const target = readScrollProgress(sections);
      progress += (target - progress) * (1 - Math.exp(-dt * 6));
      const out = controller.update(progress, elapsed);
      stage?.style.setProperty("--dp-handoff", out.handoff.toFixed(3));
      if (stage && stage.dataset.sceneAct !== String(out.act)) {
        stage.dataset.sceneAct = String(out.act);
      }
      const handedOff = out.handoff > 0.6;
      if (stage && handedOff !== (stage.dataset.handoff === "1")) {
        stage.dataset.handoff = handedOff ? "1" : "0";
      }
      for (const [el, key] of pins) placePin(el, out.anchors[key]);
      if (!readySent) {
        readySent = true;
        callbacks.current.onReady();
      }
      frame = requestAnimationFrame(tick);
    };

    const sync = () => {
      const shouldRun = visible && document.visibilityState === "visible";
      if (shouldRun && !running) {
        running = true;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onPointer);
      controller.dispose();
    };
  }, []);

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <canvas ref={canvasRef} className="dp-scene-canvas h-full w-full" />
      {labels && (
        <>
          <ScenePin
            pinRef={repaidRef}
            title="Repago del adelanto"
            amount={labels.repaid}
            tone="ink"
          />
          <ScenePin
            pinRef={emergencyRef}
            title="Fondo de emergencia"
            amount={labels.emergency}
            tone="money"
          />
          <ScenePin
            pinRef={netRef}
            title="Neto a la trabajadora"
            amount={labels.net}
            tone="bone"
          />
        </>
      )}
    </div>
  );
}

const PIN_TONES = {
  ink: "bg-ink text-bone",
  money: "bg-success text-ink",
  bone: "bg-white text-ink border border-mist",
} as const;

function ScenePin({
  pinRef,
  title,
  amount,
  tone,
}: {
  pinRef: React.RefObject<HTMLDivElement | null>;
  title: string;
  amount: string;
  tone: keyof typeof PIN_TONES;
}) {
  return (
    <div
      ref={pinRef}
      className={`absolute left-0 top-0 whitespace-nowrap rounded-xl px-3 py-1.5 text-center opacity-0 dp-shadow-layered will-change-transform ${PIN_TONES[tone]}`}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wider opacity-75">
        {title}
      </p>
      <p className="dp-tnum text-sm font-bold">
        {amount}{" "}
        <span className="text-[11px] font-medium opacity-60">USDC</span>
      </p>
    </div>
  );
}
