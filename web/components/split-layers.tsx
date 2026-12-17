"use client";

import { useEffect, useRef, useState } from "react";

export type SplitLayerItem = {
  step: string;
  title: string;
  amount: string;
  detail: string;
  tone: "ink" | "money" | "bone";
};

// No default amounts on purpose: every number shown must come from the contract
// (or be an explicit "—" placeholder when the read failed).
type SplitLayersProps = {
  grossAmount: string;
  subtitle: string;
  layers: SplitLayerItem[];
  compact?: boolean;
  defaultOpen?: boolean;
  className?: string;
};

const TONE_CLASSES: Record<SplitLayerItem["tone"], string> = {
  ink: "border-ink/15 bg-ink text-bone shadow-[0_14px_30px_-14px_rgba(15,27,45,0.45)]",
  money:
    "border-success/50 bg-success text-ink shadow-[0_18px_36px_-14px_rgba(18,163,107,0.45)]",
  bone: "border-mist bg-white text-ink dp-shadow-layered",
};

const BADGE_CLASSES: Record<SplitLayerItem["tone"], string> = {
  ink: "bg-bone/15 text-bone",
  money: "bg-bone/80 text-ink",
  bone: "bg-success/15 text-success-ink",
};

export function SplitLayers({
  grossAmount,
  subtitle,
  layers,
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
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-coral-ink">
              {subtitle}
            </p>
            <p className="dp-tnum mt-1 flex items-baseline gap-1.5 text-ink">
              <span
                className={
                  compact
                    ? "text-2xl font-extrabold"
                    : "text-3xl font-black sm:text-4xl"
                }
              >
                {grossAmount}
              </span>
              <span className="text-sm font-semibold text-ink/65">USDC</span>
            </p>
          </div>
        </div>

        <div
          className="dp-split-stage mt-6 space-y-3"
          aria-label="Desglose en tres capas"
        >
          {layers.map((layer, index) => {
            const layerClass = `dp-split-layer-${index + 1}`;
            const subMuted =
              layer.tone === "ink"
                ? "text-bone/70"
                : layer.tone === "money"
                  ? "text-ink"
                  : "text-ink/70";
            const unitMuted =
              layer.tone === "ink"
                ? "text-bone/55"
                : layer.tone === "money"
                  ? "text-ink"
                  : "text-ink/65";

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
                      <p className="text-sm font-bold sm:text-base">
                        {layer.title}
                      </p>
                      {!compact && (
                        <p
                          className={`mt-0.5 text-xs leading-relaxed sm:text-sm ${subMuted}`}
                        >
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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-mist pt-4 text-xs text-ink/70">
          <span>Si una parte falla, nada se mueve.</span>
          <span className="dp-tnum font-semibold text-ink/80">
            Bruto = repago + fondo + neto
          </span>
        </div>
      </div>
    </div>
  );
}
