import Link from "next/link";

const benefits = [
  {
    title: "Tu sueldo se reparte solo",
    description:
      "En un mismo pago se descuenta tu adelanto pendiente, se guarda una parte para tu fondo de emergencia y el resto llega a tu cuenta.",
  },
  {
    title: "Adelantos sin intereses",
    description:
      "Pide una parte de tu sueldo antes de cobrarlo. Se descuenta automáticamente de tu próximo pago, sin trámites ni cargos extra.",
  },
  {
    title: "Un pasaporte crediticio que es tuyo",
    description:
      "Cada pago a tiempo construye un historial público y verificable que puedes compartir cuando lo necesites.",
  },
];

const splitSteps = [
  {
    number: "1",
    title: "Repago del adelanto",
    description: "Si pediste un adelanto, se descuenta aquí. Sin intereses.",
  },
  {
    number: "2",
    title: "Fondo de emergencia",
    description: "Se separa el porcentaje que tú elijas para tus imprevistos.",
  },
  {
    number: "3",
    title: "Neto a tu cuenta",
    description: "El resto te llega directo en el mismo pago.",
  },
];

export default function LandingPage() {
  return (
    <main className="flex-1">
      <section className="bg-gradient-to-b from-coral/10 via-hueso to-hueso">
        <div className="mx-auto max-w-6xl px-6 pb-20 pt-16 sm:pt-24">
          <div className="max-w-3xl">
            <p className="inline-flex rounded-full border border-coral/40 bg-hueso px-3 py-1 text-xs font-semibold uppercase tracking-wide text-tinta">
              Sueldo claro, historial que abre puertas
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight text-tinta sm:text-6xl">
              Del trabajo informal al{" "}
              <span className="text-coral">
                historial crediticio verificable
              </span>
              .
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-tinta/70">
              DomesticPay hace que el pago del sueldo de las trabajadoras del
              hogar sea claro, con fondo de emergencia y un historial que puedes
              demostrar.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                href="/employer"
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-tinta px-6 py-3 font-semibold text-hueso shadow-sm transition hover:bg-tinta/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
              >
                Soy empleador/a
              </Link>
              <Link
                href="/worker"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-tinta/20 bg-hueso px-6 py-3 font-semibold text-tinta shadow-sm transition hover:border-coral hover:text-coral focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral"
              >
                Soy trabajadora
              </Link>
            </div>
          </div>

          <ul className="mt-16 grid gap-5 md:grid-cols-3" aria-label="Beneficios">
            {benefits.map((benefit, index) => (
              <li
                key={benefit.title}
                className="rounded-2xl border border-tinta/10 bg-white p-6 shadow-sm"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-coral/20 text-sm font-bold text-tinta">
                  {index + 1}
                </span>
                <h2 className="mt-4 text-lg font-bold text-tinta">
                  {benefit.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-tinta/70">
                  {benefit.description}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="como-funciona" className="border-t border-tinta/10 bg-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-coral">
              Cómo funciona
            </p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-tinta sm:text-4xl">
              Un pago. Tres destinos. Todo claro.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-tinta/70">
              Cada vez que tu empleador/a te paga, el contrato de DomesticPay
              reparte el sueldo automáticamente con las reglas que acordaron.
              Tú no tienes que calcular nada.
            </p>
            <p className="mt-4 text-base leading-relaxed text-tinta/70">
              Todo pasa en un solo movimiento: si una parte falla, no se mueve
              nada. Y cada pago queda registrado para construir tu pasaporte
              crediticio.
            </p>
            <div className="mt-8 rounded-2xl border border-tinta/10 bg-hueso p-5">
              <p className="text-sm font-semibold text-tinta">
                Para empleadores/as
              </p>
              <p className="mt-1 text-sm text-tinta/70">
                Registra a tu trabajadora, acuerda el sueldo y paga desde un
                solo lugar.
              </p>
              <p className="mt-4 text-sm font-semibold text-tinta">
                Para trabajadoras
              </p>
              <p className="mt-1 text-sm text-tinta/70">
                Pide adelantos sin intereses, elige cuánto ahorrar y comparte tu
                pasaporte.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-tinta/10 bg-hueso p-6 shadow-sm sm:p-8">
            <div className="rounded-2xl bg-tinta p-5 text-hueso">
              <p className="text-xs font-semibold uppercase tracking-wide text-coral">
                Sueldo bruto
              </p>
              <p className="mt-1 text-2xl font-bold">
                Lo que paga tu empleador/a
              </p>
            </div>
            <div
              aria-hidden="true"
              className="flex justify-center py-3 text-2xl font-bold text-coral"
            >
              ↓
            </div>
            <ol className="space-y-3">
              {splitSteps.map((step) => (
                <li
                  key={step.number}
                  className="flex gap-4 rounded-2xl border border-tinta/10 bg-white p-4"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-coral/20 text-sm font-bold text-tinta">
                    {step.number}
                  </span>
                  <div>
                    <p className="font-semibold text-tinta">{step.title}</p>
                    <p className="mt-1 text-sm text-tinta/70">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-center text-xs leading-relaxed text-tinta/60">
              El contrato aplica el porcentaje de ahorro que elijas y calcula el
              split exacto en cada pago.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
