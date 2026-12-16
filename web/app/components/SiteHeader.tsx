import Image from "next/image";
import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="border-b border-tinta/10 bg-hueso/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-tinta"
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
          className="flex items-center gap-5 text-sm font-medium text-tinta/70"
        >
          <Link href="/" className="hover:text-coral">
            Inicio
          </Link>
          <Link href="/employer" className="hover:text-coral">
            Empleador/a
          </Link>
          <Link href="/worker" className="hover:text-coral">
            Trabajadora
          </Link>
        </nav>
      </div>
    </header>
  );
}
