"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BrandMark } from "@/components/brand-mark";
import { CONTRACT_ID, EXPLORER_CONTRACT_URL } from "@/lib/contract";
import { DEMO_WORKER } from "@/lib/demo";

// Inline 24px stroke icons: no icon library, a few hundred bytes in total.
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5 shrink-0"
    >
      {children}
    </svg>
  );
}

const ICONS = {
  // Paying: a briefcase.
  employer: (
    <Icon>
      <rect x="3" y="7" width="18" height="13" rx="2.5" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M3 12.5h18" />
    </Icon>
  ),
  // Getting paid and saving: a wallet.
  worker: (
    <Icon>
      <path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h13a2 2 0 0 0 2-2v-3" />
      <path d="M3 7a3 3 0 0 0 3 3h13a2 2 0 0 1 2 2v1" />
      <path d="M21 13h-4a2 2 0 0 0 0 4h4z" />
    </Icon>
  ),
  // Credit passport: an ID card with a check.
  passport: (
    <Icon>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="9" cy="10.5" r="2" />
      <path d="M5.8 16c.6-1.5 1.8-2.3 3.2-2.3s2.6.8 3.2 2.3" />
      <path d="m14.5 11 1.5 1.5 3-3" />
    </Icon>
  ),
};

const NAV = [
  {
    href: "/employer",
    match: "/employer",
    label: "Employer",
    short: "Pay",
    icon: ICONS.employer,
  },
  {
    href: "/worker",
    match: "/worker",
    label: "Worker",
    short: "Get paid",
    icon: ICONS.worker,
  },
  {
    href: `/passport/${DEMO_WORKER}`,
    match: "/passport",
    label: "Passport",
    short: "Passport",
    icon: ICONS.passport,
    title: "See a real sample credit passport",
  },
] as const;

type Pill = { x: number; w: number } | null;

// useLayoutEffect warns during server rendering; the header renders on the server too.
const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<Pill>(null);
  const [hover, setHover] = useState<Pill>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const progressRef = useRef<HTMLSpanElement>(null);

  const activeIndex = NAV.findIndex(
    (item) =>
      pathname === item.match || pathname.startsWith(`${item.match}/`),
  );

  // Scroll state + reading progress, batched into one frame per scroll burst.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      setScrolled(y > 12);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, y / max) : 0;
      progressRef.current?.style.setProperty("--dp-progress", String(progress));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const measure = useCallback((index: number): Pill => {
    const el = linkRefs.current[index];
    const list = listRef.current;
    if (!el || !list) return null;
    // Measure against the list itself: each link's offsetParent is its <li>.
    const listBox = list.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    return { x: box.left - listBox.left - list.clientLeft, w: box.width };
  }, []);

  // The active pill slides to the current route and follows layout changes.
  useIsoLayoutEffect(() => {
    const place = () => setActive(activeIndex >= 0 ? measure(activeIndex) : null);
    place();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeIndex, measure]);

  return (
    <header
      data-scrolled={scrolled ? "true" : "false"}
      className="dp-header sticky top-0 z-40 print:hidden"
    >
      <div className="dp-header-bar">
        <div className="dp-shell dp-header-inner flex items-center justify-between gap-2">
          <Link
            href="/"
            aria-label="DomesticPay, home"
            className="dp-brand group inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl pr-1 text-base font-extrabold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:text-lg"
          >
            <span className="dp-brand-tile">
              <BrandMark
                width={42}
                className="h-auto w-8 text-ink sm:w-9"
                accentClassName="dp-brand-accent"
              />
            </span>
            <span className="dp-brand-word">DomesticPay</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <a
              href={EXPLORER_CONTRACT_URL}
              target="_blank"
              rel="noreferrer"
              className="dp-live-badge hidden items-center gap-2 rounded-full border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success-ink transition-colors hover:border-success/60 hover:bg-success/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral md:inline-flex"
              title={`Data is read live from contract ${CONTRACT_ID} on Stellar Testnet`}
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              Live on testnet
              <span aria-hidden="true" className="hidden text-success-ink/70 xl:inline">
                ↗
              </span>
            </a>

            <nav aria-label="Main">
              <ul
                ref={listRef}
                onPointerLeave={() => setHover(null)}
                className="dp-nav relative flex items-center gap-0.5 rounded-2xl p-1 sm:gap-1"
              >
                {/* Hover ghost and active pill: two layers that glide between items. */}
                <span
                  aria-hidden="true"
                  className="dp-nav-ghost"
                  style={{
                    opacity: hover && !(active && hover.x === active.x) ? 1 : 0,
                    transform: `translateX(${hover?.x ?? active?.x ?? 0}px)`,
                    width: hover?.w ?? active?.w ?? 0,
                  }}
                />
                <span
                  aria-hidden="true"
                  className="dp-nav-pill"
                  style={{
                    opacity: active ? 1 : 0,
                    transform: `translateX(${active?.x ?? 0}px)`,
                    width: active?.w ?? 0,
                  }}
                />
                {NAV.map((item, index) => {
                  const isActive = index === activeIndex;
                  return (
                    <li key={item.match} className="relative z-10">
                      <Link
                        ref={(el) => {
                          linkRefs.current[index] = el;
                        }}
                        href={item.href}
                        title={"title" in item ? item.title : undefined}
                        aria-current={isActive ? "page" : undefined}
                        onPointerEnter={() => setHover(measure(index))}
                        onFocus={() => setHover(measure(index))}
                        onBlur={() => setHover(null)}
                        className={`dp-nav-link flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:min-w-0 sm:flex-row sm:gap-2 sm:px-3.5 sm:text-sm ${
                          isActive ? "text-bone" : "text-ink/75 hover:text-ink"
                        }`}
                      >
                        <span className="dp-nav-icon">{item.icon}</span>
                        <span className="whitespace-nowrap sm:hidden">{item.short}</span>
                        <span className="hidden sm:inline">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>
        <span
          ref={progressRef}
          aria-hidden="true"
          className="dp-header-progress"
        />
      </div>
    </header>
  );
}
