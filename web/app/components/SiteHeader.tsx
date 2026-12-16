import Image from "next/image";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-mist bg-bone print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-bold tracking-tight text-ink sm:text-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
        >
          <Image
            src="/brand/mark.svg"
            alt=""
            aria-hidden="true"
            width={34}
            height={25}
            unoptimized
            priority
          />
          DomesticPay
        </Link>
        <nav
          aria-label="Principal"
          className="flex items-center gap-0.5 text-[13px] font-medium text-ink/80 sm:gap-3 sm:text-sm"
        >
          <Link
            href="/employer"
            className="inline-flex min-h-11 items-center rounded-xl px-2 transition hover:text-coral-ink sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Empleador/a
          </Link>
          <Link
            href="/worker"
            className="inline-flex min-h-11 items-center rounded-xl px-2 transition hover:text-coral-ink sm:px-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
          >
            Trabajadora
          </Link>
        </nav>
      </div>
    </header>
  );
}
