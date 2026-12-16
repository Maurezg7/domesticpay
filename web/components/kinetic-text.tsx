import type { CSSProperties, ReactNode } from "react";

// Kinetic typography, CSS only (see "Tipografía cinética" in docs/context/10-design.md).
// The text stays real HTML: words are split into spans, never drawn in a canvas.
//   rise  — words slide up out of a mask on load (hero).
//   scrub — words go from thin and faint to full weight as the heading crosses the viewport.
//   drop  — letters fall into place like bricks, driven by scroll.
// Everything is static under prefers-reduced-motion or without scroll timelines.

type Segment = { text: string; className?: string };
type Variant = "rise" | "scrub" | "drop";
type Tag = "h1" | "h2" | "h3" | "p";

const indexStyle = (i: number) => ({ "--i": i }) as CSSProperties;

export function KineticText({
  as: Tag = "h2",
  variant,
  segments,
  className = "",
}: {
  as?: Tag;
  variant: Variant;
  segments: Segment[];
  className?: string;
}) {
  const label = segments.map((s) => s.text).join("");
  let index = 0;
  const nodes: ReactNode[] = [];

  segments.forEach((segment, s) => {
    for (const [t, token] of segment.text.split(/(\s+)/).entries()) {
      if (!token) continue;
      const key = `${s}-${t}`;
      if (/^\s+$/.test(token)) {
        nodes.push(" ");
        continue;
      }
      if (variant === "drop") {
        // Letters are split, so the heading carries the readable label.
        nodes.push(
          <span
            key={key}
            className={`dp-kw ${segment.className ?? ""}`}
            aria-hidden="true"
          >
            {Array.from(token).map((ch, c) => (
              <span key={c} className="dp-kl" style={indexStyle(index++)}>
                {ch}
              </span>
            ))}
          </span>,
        );
      } else {
        nodes.push(
          <span
            key={key}
            className={`dp-kw ${segment.className ?? ""}`}
            data-text={token}
          >
            <span className="dp-kw-in" style={indexStyle(index++)}>
              {token}
            </span>
          </span>,
        );
      }
    }
  });

  return (
    <Tag
      className={`dp-kinetic dp-kinetic-${variant} ${className}`}
      aria-label={variant === "drop" ? label : undefined}
    >
      {nodes}
    </Tag>
  );
}

/** Button/link label that rolls up to a copy of itself on hover or focus. */
export function RollLabel({ children }: { children: string }) {
  return (
    <span className="dp-roll">
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

/** Integer that counts up from 0 on first paint (CSS @property). */
export function CountUp({
  value,
  className = "",
}: {
  value: number;
  className?: string;
}) {
  return (
    <span className={className}>
      <span className="sr-only">{value}</span>
      <span
        aria-hidden="true"
        className="dp-count"
        style={{ "--to": value } as CSSProperties}
      />
    </span>
  );
}

/** Full-bleed band of oversized type that slides sideways with the scroll. */
export function KineticMarquee({
  rows,
  label,
}: {
  rows: string[][];
  label: string;
}) {
  return (
    <section
      aria-label={label}
      className="dp-marquee relative overflow-hidden bg-ink py-14 text-bone sm:py-20"
    >
      <p className="sr-only">{label}</p>
      {rows.map((words, r) => (
        <div
          key={r}
          aria-hidden="true"
          className={`dp-marquee-row ${r % 2 ? "dp-marquee-rev" : ""}`}
        >
          {[0, 1, 2].map((copy) => (
            <span key={copy} className="dp-marquee-track">
              {words.map((word, w) => (
                <span
                  key={w}
                  className={
                    (w + r) % 2 ? "dp-outline" : w % 3 === 0 ? "text-coral" : ""
                  }
                >
                  {word}
                  <span className="dp-marquee-dot">●</span>
                </span>
              ))}
            </span>
          ))}
        </div>
      ))}
    </section>
  );
}
