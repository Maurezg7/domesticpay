// The DomesticPay mark as inline SVG. The chevrons use currentColor so the logo
// follows the surrounding text color (and survives forced dark modes, which
// recolor text but never <img> files); the coral accent stays brand coral.
export function BrandMark({
  width = 42,
  className = "",
  accentClassName = "",
}: {
  width?: number;
  className?: string;
  accentClassName?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="80 168 348 248"
      width={width}
      height={Math.round((width * 248) / 348)}
      className={className}
    >
      <path
        d="M112 330 L232 210 L336 314M178 384 L232 330 L286 384"
        fill="none"
        stroke="currentColor"
        strokeWidth={44}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M330 196 L396 262"
        stroke="#E8715A"
        strokeWidth={44}
        strokeLinecap="round"
        className={accentClassName}
      />
    </svg>
  );
}
