"use client";

import { useEffect, useRef, useState } from "react";

export type SplitLayerItem = {
  step: string;
  title: string;
  amount: string;
  detail: string;
  tone: "ink" | "coral" | "bone";
};

const DEFAULT_LAYERS: SplitLayerItem[] = [
  {
    step: "01",
    title: "Repago del adelanto",
    amount: "20.00",
    detail: "Se descuenta solo si pediste uno. Sin intereses.",
    tone: "ink",
  },
  {
    step: "02",
    title: "Fondo de emergencia",
    amount: "10.00",
    detail: "Tu porcentaje elegido queda protegido en tu fondo.",
    tone: "coral",
  },
  {
    step: "03",
    title: "Neto a tu cuenta",
    amount: "70.00",
    detail: "Disponible al instante para ti en la misma transacción.",
    tone: "bone",
  },
];

type SplitLayersProps = {
  grossAmount?: string;
  subtitle?: string;
  layers?: SplitLayerItem[];
  compact?: boolean;
  defaultOpen?: boolean;
  className?: string;
};

const TONE_CLASSES: Record<SplitLayerItem["tone"], string> = {
  ink: "border-ink/15 bg-ink text-bone shadow-[0_14px_30px_-14px_rgba(15,27,45,0.45)]",
  coral:
    "border-coral/50 bg-coral text-ink shadow-[0_18px_36px_-14px_rgba(232,113,90,0.48)]",
  bone: "border-mist bg-white text-ink dp-shadow-layered",
};

const BADGE_CLASSES: Record<SplitLayerItem["tone"], string> = {
  ink: "bg-bone/15 text-bone",
  coral: "bg-ink/15 text-ink",
  bone: "bg-success/15 text-success",
};

export function SplitLayers({
  grossAmount = "100.00",
  subtitle = "Sueldo bruto · 1 sola transacción",
  layers = DEFAULT_LAYERS,
  compact = false,
  defaultOpen = false,
  className = "",
}: SplitLayersProps) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsOpen(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.28 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={sceneRef}
      data-split={isOpen ? "open" : "closed"}
      className={`dp-split-scene ${className}`}
    >
      <div className="rounded-3xl border border-mist bg-bone/90 p-5 dp-shadow-layered sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-coral">
              {subtitle}
            </p>
            <p className="dp-tnum mt-1 flex items-baseline gap-1.5 text-ink">
              <span className={compact ? "text-2xl font-extrabold" : "text-3xl font-black sm:text-4xl"}>
                {grossAmount}
              </span>
              <span className="text-sm font-semibold text-ink/50">USDC</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-pressed={isOpen}
            className="inline-flex min-h-11 items-center rounded-full border border-mist bg-white px-4 py-2 text-xs font-semibold text-ink transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            {isOpen ? "Unir en 1 pago" : "Separar en capas"}
          </button>
        </div>

        <div className="dp-split-stage mt-6 space-y-3" aria-label="Desglose en tres capas">
          {layers.map((layer, index) => {
            const layerClass = `dp-split-layer-${index + 1}`;
            const subMuted =
              layer.tone === "ink"
                ? "text-bone/70"
                : layer.tone === "coral"
                  ? "text-ink/80"
                  : "text-ink/65";
            const unitMuted =
              layer.tone === "ink"
                ? "text-bone/55"
                : layer.tone === "coral"
                  ? "text-ink/65"
                  : "text-ink/45";

            return (
              <div
                key={layer.step}
                className={`dp-split-layer ${layerClass} rounded-2xl border ${compact ? "p-3.5" : "p-4 sm:p-5"} ${TONE_CLASSES[layer.tone]}`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span
                      className={`dp-tnum inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${BADGE_CLASSES[layer.tone]}`}
                    >
                      {layer.step}
                    </span>
                    <div>
                      <p className="text-sm font-bold sm:text-base">{layer.title}</p>
                      {!compact && (
                        <p className={`mt-0.5 text-xs leading-relaxed sm:text-sm ${subMuted}`}>
                          {layer.detail}
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="dp-tnum shrink-0 text-right">
                    <span className="text-lg font-extrabold sm:text-xl">
                      {layer.amount}
                    </span>
                    <span className={`ml-1 text-xs font-semibold ${unitMuted}`}>
                      USDC
                    </span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-mist pt-4 text-xs text-ink/60">
          <span>Si una parte falla, nada se mueve.</span>
          <span className="dp-tnum font-semibold text-ink/80">
            Bruto = repago + fondo + neto
          </span>
        </div>
      </div>
    </div>
  );
}
