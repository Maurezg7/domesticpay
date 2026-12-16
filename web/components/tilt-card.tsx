"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";

type TiltCardProps = {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  introSpin?: boolean;
  glare?: boolean;
  disabled?: boolean;
  perspective?: number;
};

type PointerSample = {
  clientX: number;
  clientY: number;
};

function prefersStaticPresentation(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    window.matchMedia("(pointer: coarse)").matches
  );
}

export function TiltCard({
  children,
  className = "",
  maxTilt = 10,
  introSpin = false,
  glare = true,
  disabled = false,
  perspective = 1100,
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const sampleRef = useRef<PointerSample | null>(null);

  const cancelPendingFrame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelPendingFrame();
    };
  }, [cancelPendingFrame]);

  const applyTilt = useCallback(() => {
    rafRef.current = null;
    const el = cardRef.current;
    const sample = sampleRef.current;
    if (!el || !sample) return;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const nx = Math.max(0, Math.min(1, (sample.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (sample.clientY - rect.top) / rect.height));

    const rx = (0.5 - ny) * maxTilt * 2;
    const ry = (nx - 0.5) * maxTilt * 2;
    const angle = Math.round(
      Math.atan2(ny - 0.5, nx - 0.5) * (180 / Math.PI) + 125,
    );

    el.dataset.tilting = "true";
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--hx", `${(nx * 100).toFixed(1)}%`);
    el.style.setProperty("--hy", `${(ny * 100).toFixed(1)}%`);
    el.style.setProperty("--hangle", `${angle}deg`);
    el.style.setProperty("--glare", "1");
  }, [maxTilt]);

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (disabled || event.pointerType === "touch" || prefersStaticPresentation()) {
        return;
      }
      sampleRef.current = { clientX: event.clientX, clientY: event.clientY };
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(applyTilt);
      }
    },
    [applyTilt, disabled],
  );

  const handlePointerLeave = useCallback(() => {
    cancelPendingFrame();
    sampleRef.current = null;
    const el = cardRef.current;
    if (!el) return;

    el.dataset.tilting = "false";
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--hx", "50%");
    el.style.setProperty("--hy", "50%");
    el.style.setProperty("--glare", "0");
  }, [cancelPendingFrame]);

  const wrapStyle = {
    "--dp-perspective": `${perspective}px`,
  } as CSSProperties;

  const surface = (
    <div
      ref={cardRef}
      data-tilting="false"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`dp-tilt-card ${className}`}
    >
      {children}
      {glare && <div className="dp-holo" aria-hidden="true" />}
    </div>
  );

  return (
    <div className="dp-tilt-wrap" style={wrapStyle}>
      {introSpin ? <div className="dp-tilt-enter">{surface}</div> : surface}
    </div>
  );
}
