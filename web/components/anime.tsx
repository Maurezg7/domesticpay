"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { stroopsToUsdc } from "@/lib/format";

// anime.js where CSS falls short: decimal count-ups, spring/stagger entrances
// and the "sober celebration" when money arrives. Loaded on demand in the
// browser only, and skipped entirely under prefers-reduced-motion.
// The numbers animate between values read from the contract; the last frame
// always prints the exact contract value.

const loadAnime = () => import("animejs");

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

type Stoppable = { pause: () => unknown };

/**
 * USDC amount that counts from its previous value (or from 0 on first view)
 * to the new one. `onIncrease` fires when the amount goes up after the first render.
 */
export function AnimatedAmount({
  stroops,
  className = "",
  onIncrease,
}: {
  stroops: bigint;
  className?: string;
  onIncrease?: () => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // Last value fully shown; only updated when an animation completes.
  const shown = useRef<bigint | null>(null);
  const increaseRef = useRef(onIncrease);
  useEffect(() => {
    increaseRef.current = onIncrease;
  }, [onIncrease]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const finalText = stroopsToUsdc(stroops);
    const previous = shown.current;
    if (previous === stroops || prefersReducedMotion()) {
      shown.current = stroops;
      el.textContent = finalText;
      return;
    }
    if (previous !== null && stroops > previous) increaseRef.current?.();

    let cancelled = false;
    let anim: Stoppable | undefined;
    const start = () =>
      loadAnime().then(({ animate }) => {
        if (cancelled) return;
        const state = { v: previous === null ? 0 : Number(previous) / 1e7 };
        anim = animate(state, {
          v: Number(stroops) / 1e7,
          duration: previous === null ? 1400 : 1100,
          ease: "outExpo",
          onUpdate: () => {
            el.textContent = state.v.toFixed(2);
          },
          onComplete: () => {
            el.textContent = finalText;
            shown.current = stroops;
          },
        });
      });

    // First count waits until the amount is on screen.
    if (previous === null) {
      const io = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        void start();
      });
      io.observe(el);
      return () => {
        cancelled = true;
        io.disconnect();
        anim?.pause();
        el.textContent = finalText;
      };
    }
    void start();
    return () => {
      cancelled = true;
      anim?.pause();
      el.textContent = finalText;
    };
  }, [stroops]);

  return (
    <span ref={ref} className={`dp-tnum ${className}`}>
      {stroopsToUsdc(stroops)}
    </span>
  );
}

/**
 * Animates the `[data-anime]` descendants the first time the block enters the viewport.
 *   rise — items lift in with a stagger.
 *   bars — progress fills grow from the left with a spring.
 */
export function AnimeReveal({
  children,
  mode = "rise",
  className = "",
}: {
  children: ReactNode;
  mode?: "rise" | "bars";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
    const items = Array.from(
      root.querySelectorAll<HTMLElement>("[data-anime]"),
    );
    if (items.length === 0) return;

    // Text blocks only animate when they start below the fold, so nothing visible
    // flashes away; bars always grow, it reads as the data loading in.
    const below = root.getBoundingClientRect().top > window.innerHeight;
    if (!below && mode !== "bars") return;
    for (const item of items) item.style.opacity = "0";

    let cancelled = false;
    let anim: Stoppable | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        void loadAnime().then(({ animate, stagger, createSpring }) => {
          if (cancelled) return;
          anim =
            mode === "bars"
              ? animate(items, {
                  opacity: { from: 0, to: 1, duration: 200 },
                  scaleX: { from: 0, to: 1 },
                  delay: stagger(110),
                  ease: createSpring({ stiffness: 120, damping: 11 }),
                })
              : animate(items, {
                  opacity: { from: 0, to: 1 },
                  y: { from: 28, to: 0 },
                  delay: stagger(70),
                  duration: 750,
                  ease: "outCubic",
                });
        });
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    io.observe(root);
    return () => {
      cancelled = true;
      io.disconnect();
      anim?.pause();
      for (const item of items) item.style.opacity = "";
    };
  }, [mode]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Emergency-fund tile: a green drop falls into it and it pulses when the fund grows. */
export function FundTile({
  stroops,
  title,
  footer,
  className = "",
}: {
  stroops: bigint;
  title: ReactNode;
  footer: ReactNode;
  className?: string;
}) {
  const dropRef = useRef<HTMLSpanElement>(null);
  const tileRef = useRef<HTMLDivElement>(null);

  const celebrate = useCallback(() => {
    const drop = dropRef.current;
    const tile = tileRef.current;
    if (!drop || !tile || prefersReducedMotion()) return;
    void loadAnime().then(({ createTimeline }) => {
      createTimeline()
        .add(drop, {
          opacity: [
            { to: 1, duration: 120 },
            { to: 0, duration: 260, delay: 420 },
          ],
          y: { from: -90, to: 0, duration: 560, ease: "inQuad" },
          scale: { from: 1, to: 0.35, duration: 560, ease: "inQuad" },
        })
        .add(
          tile,
          { scale: [1, 1.035, 1], duration: 520, ease: "outElastic(1, .6)" },
          "-=300",
        );
    });
  }, []);

  return (
    <div ref={tileRef} className={`relative ${className}`}>
      <span
        ref={dropRef}
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-4 h-3.5 w-3.5 rounded-full bg-success opacity-0 shadow-[0_0_14px_rgba(18,163,107,0.7)]"
      />
      {title}
      <span className="mt-1 block text-2xl font-extrabold text-ink">
        <AnimatedAmount stroops={stroops} onIncrease={celebrate} />{" "}
        <span className="text-[0.6em] font-medium opacity-60">USDC</span>
      </span>
      {footer}
    </div>
  );
}
