"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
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
    label: "Empleador/a",
    short: "Pagar",
    icon: ICONS.employer,
  },
  {
    href: "/worker",
    match: "/worker",
    label: "Trabajadora",
    short: "Cobrar",
    icon: ICONS.worker,
  },
  {
    href: `/passport/${DEMO_WORKER}`,
    match: "/passport",
    label: "Pasaporte",
    short: "Pasaporte",
    icon: ICONS.passport,
    title: "Ver un pasaporte crediticio real de ejemplo",
  },
] as const;

export function SiteHeader() {
  const pathname = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 border-b bg-bone/95 backdrop-blur-sm transition-[box-shadow,border-color] duration-300 print:hidden ${
        scrolled
          ? "border-mist shadow-[0_1px_0_rgba(15,27,45,0.04),0_8px_24px_-12px_rgba(15,27,45,0.18)]"
          : "border-transparent"
      }`}
    >
      <div className="dp-shell flex items-center justify-between gap-2 py-1.5 sm:py-2.5">
        <Link
          href="/"
          aria-label="DomesticPay, inicio"
          className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl pr-1 text-base font-extrabold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:text-lg"
        >
          <Image
            src="/brand/mark.svg"
            alt=""
            aria-hidden="true"
            width={42}
            height={31}
            unoptimized
            priority
            className="h-auto w-9 transition-transform duration-300 ease-out group-hover:-translate-y-0.5 sm:w-[42px]"
          />
          <span>DomesticPay</span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success-ink lg:inline-flex"
            title="Los datos se leen en vivo del contrato en Stellar Testnet"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            Testnet en vivo
          </span>

          <nav aria-label="Principal">
            <ul className="flex items-center gap-0.5 sm:gap-1">
              {NAV.map((item) => {
                const active =
                  pathname === item.match ||
                  pathname.startsWith(`${item.match}/`);
                return (
                  <li key={item.match}>
                    <Link
                      href={item.href}
                      title={"title" in item ? item.title : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[11px] font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral sm:min-w-0 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm ${
                        active
                          ? "bg-ink text-bone"
                          : "text-ink/75 hover:bg-coral/12 hover:text-coral-ink"
                      }`}
                    >
                      {item.icon}
                      <span className="sm:hidden">{item.short}</span>
                      <span className="hidden sm:inline">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>
    </header>
  );
}
