// Passport score as a tilted 3D orbit: one ring per pillar, stacked in depth.
// Every arc length is a value read from the contract (get_credit_profile);
// nothing here is invented. Server-renderable: pure SVG + CSS.

type OrbitPillar = { label: string; bps: number };

const RING_STYLES = [
  { stroke: "#faf7f2", z: 0 },
  { stroke: "rgba(250,247,242,0.55)", z: 26 },
  { stroke: "#f0603f", z: 52 },
  { stroke: "#12a36b", z: 78 },
];

export function ScoreOrbit({
  score,
  pillars,
  className = "",
}: {
  score: number;
  pillars: OrbitPillar[];
  className?: string;
}) {
  const size = 220;
  const center = size / 2;
  return (
    <div
      className={`dp-orbit relative ${className}`}
      role="img"
      aria-label={`Score ${score} of 1000. ${pillars
        .map((p) => `${p.label} ${Math.round(p.bps / 100)}%`)
        .join(", ")}.`}
    >
      <div className="dp-orbit-rig relative mx-auto aspect-square w-full max-w-[15rem]">
        <div className="dp-orbit-spin absolute inset-0">
          {pillars.slice(0, 4).map((pillar, index) => {
            const style = RING_STYLES[index];
            const radius = 96 - index * 17;
            const circumference = 2 * Math.PI * radius;
            const share = Math.max(0, Math.min(10_000, pillar.bps)) / 10_000;
            return (
              <svg
                key={pillar.label}
                viewBox={`0 0 ${size} ${size}`}
                className="dp-orbit-ring"
                style={{ ["--z" as string]: `${style.z}px` }}
                aria-hidden="true"
              >
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="rgba(250,247,242,0.1)"
                  strokeWidth={9}
                />
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={style.stroke}
                  strokeWidth={9}
                  strokeLinecap="round"
                  strokeDasharray={`${circumference * share} ${circumference}`}
                  transform={`rotate(-90 ${center} ${center})`}
                />
              </svg>
            );
          })}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] font-semibold text-bone/70">
        {pillars.slice(0, 4).map((pillar, index) => (
          <li key={pillar.label} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ background: RING_STYLES[index].stroke }}
            />
            {pillar.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
