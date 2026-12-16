export function PassportSkeleton() {
  return (
    <main
      aria-busy="true"
      aria-label="Cargando pasaporte crediticio"
      className="flex-1"
    >
      <section className="bg-ink pb-16 pt-10 text-bone sm:pb-20 sm:pt-12">
        <div className="mx-auto max-w-4xl px-6">
          <div className="mb-8 flex items-center justify-between gap-3">
            <div className="dp-skeleton h-5 w-32 rounded-full bg-bone/15" />
            <div className="dp-skeleton h-7 w-48 rounded-full bg-bone/15" />
          </div>

          <div className="rounded-3xl border border-bone/15 bg-ink-soft p-6 sm:p-10">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-bone/10 pb-6">
              <div className="space-y-2.5">
                <div className="dp-skeleton h-4 w-44 rounded-full bg-bone/15" />
                <div className="dp-skeleton h-9 w-64 rounded-2xl bg-bone/20" />
                <div className="dp-skeleton h-4 w-40 rounded-full bg-bone/10" />
              </div>
              <div className="dp-skeleton h-10 w-24 rounded-xl bg-bone/15" />
            </div>

            <div className="mt-8 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
              <div className="space-y-3">
                <div className="dp-skeleton h-4 w-32 rounded-full bg-bone/15" />
                <div className="dp-skeleton h-16 w-48 rounded-2xl bg-bone/20" />
              </div>
              <div className="dp-skeleton h-24 w-36 rounded-2xl bg-coral/25" />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-bone py-14">
        <div className="mx-auto max-w-4xl space-y-10 px-6">
          <div className="rounded-3xl border border-mist bg-white p-6 sm:p-10">
            <div className="dp-skeleton h-4 w-36 rounded-full bg-ink/10" />
            <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="space-y-2.5">
                  <div className="flex justify-between">
                    <div className="dp-skeleton h-4 w-28 rounded-full bg-ink/10" />
                    <div className="dp-skeleton h-4 w-12 rounded-full bg-ink/10" />
                  </div>
                  <div className="dp-skeleton h-2.5 w-full rounded-full bg-ink/10" />
                  <div className="dp-skeleton h-3 w-40 rounded-full bg-ink/10" />
                </div>
              ))}
            </div>

            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-mist pt-8 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-2xl border border-mist bg-bone p-4 space-y-2"
                >
                  <div className="dp-skeleton h-3 w-24 rounded-full bg-ink/10" />
                  <div className="dp-skeleton h-7 w-20 rounded-xl bg-ink/15" />
                  <div className="dp-skeleton h-3 w-16 rounded-full bg-ink/10" />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-mist bg-white p-6 sm:p-8 space-y-4">
            <div className="dp-skeleton h-6 w-44 rounded-xl bg-ink/15" />
            <div className="dp-skeleton h-4 w-full max-w-xl rounded-full bg-ink/10" />
            <div className="dp-skeleton h-20 w-full rounded-2xl bg-ink/10" />
          </div>
        </div>
      </section>
    </main>
  );
}
