import Link from "next/link";

export default function EmployerPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-20">
      <div className="rounded-3xl border border-tinta/10 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-coral">
          Próximamente
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-tinta">
          Panel del empleador
        </h1>
        <p className="mt-4 leading-relaxed text-tinta/70">
          Muy pronto vas a poder registrar a tus trabajadoras, pagar sueldos y
          revisar los adelantos pendientes desde aquí.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-xl border border-tinta/20 px-5 py-2.5 text-sm font-semibold text-tinta hover:border-coral hover:text-coral"
        >
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
