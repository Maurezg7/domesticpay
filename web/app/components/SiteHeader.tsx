import Image from "next/image";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-mist bg-bone/85 backdrop-blur-md print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2.5 text-lg font-bold tracking-tight text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
        >
          <Image
            src="/brand/mark.svg"
            alt=""
            aria-hidden="true"
            width={40}
            height={29}
            unoptimized
            priority
          />
          DomesticPay
        </Link>
        <nav
          aria-label="Principal"
          className="flex items-center gap-2 text-sm font-medium text-ink/75 sm:gap-4"
        >
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-xl px-2.5 transition hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Inicio
          </Link>
          <Link
            href="/employer"
            className="inline-flex min-h-11 items-center rounded-xl px-2.5 transition hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Empleador/a
          </Link>
          <Link
            href="/worker"
            className="inline-flex min-h-11 items-center rounded-xl px-2.5 transition hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Trabajadora
          </Link>
        </nav>
      </div>
    </header>
  );
}
