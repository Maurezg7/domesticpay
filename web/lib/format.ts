// DomesticPay uses USDC with 7 decimals (1 USDC = 10_000_000 stroops).
// UI amounts are always shown with 2 decimals.
export const STROOPS_PER_USDC = 10_000_000n;
const USDC_DECIMALS = 7;

export type StroopAmount = bigint | string | number;

function toBigInt(value: StroopAmount): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      throw new RangeError("Stroops must be an integer.");
    }
    return BigInt(value);
  }
  return BigInt(value.trim());
}

/** Converts stroops (contract units) to a USDC string with 2 decimals. */
export function stroopsToUsdc(stroops: StroopAmount): string {
  const value = toBigInt(stroops);
  const negative = value < 0n;
  const abs = negative ? -value : value;

  let whole = abs / STROOPS_PER_USDC;
  const remainder = abs % STROOPS_PER_USDC;

  // Round half up to cents.
  let cents = (remainder * 100n + STROOPS_PER_USDC / 2n) / STROOPS_PER_USDC;
  if (cents === 100n) {
    whole += 1n;
    cents = 0n;
  }

  const formatted = `${whole.toString()}.${cents.toString().padStart(2, "0")}`;
  return negative && (whole !== 0n || cents !== 0n)
    ? `-${formatted}`
    : formatted;
}

/** Converts stroops to a display string such as "300.00 USDC". */
export function formatUsdc(stroops: StroopAmount): string {
  return `${stroopsToUsdc(stroops)} USDC`;
}

/** Converts a USDC amount (up to 7 decimals) to stroops. */
export function usdcToStroops(usdc: string | number): bigint {
  const raw = typeof usdc === "number" ? String(usdc) : usdc.trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) {
    throw new Error("Monto en USDC inválido.");
  }

  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholePart, fracPart = ""] = unsigned.split(".");

  if (fracPart.length > USDC_DECIMALS) {
    throw new Error("El monto tiene demasiados decimales.");
  }

  const whole = BigInt(wholePart);
  const frac = BigInt(
    (fracPart + "0".repeat(USDC_DECIMALS)).slice(0, USDC_DECIMALS),
  );
  const result = whole * STROOPS_PER_USDC + frac;
  return negative ? -result : result;
}

/** Clamps bps (0..=10_000) and returns a 0..=100 percentage for visual bars. */
export function bpsToPercent(bps: number): number {
  if (!Number.isFinite(bps)) return 0;
  return Math.max(0, Math.min(100, bps / 100));
}

/** Formats bps as a short percentage label, e.g. 10000 -> "100%". */
export function formatBps(bps: number): string {
  const percent = bpsToPercent(bps);
  return `${percent.toFixed(1).replace(/\.0$/, "")}%`;
}

/** Ledgers per day at ~5 s per ledger. */
export const LEDGERS_PER_DAY = 17_280;

/** Pay period in words, from its length in ledgers (~5 s each). */
export function formatPeriod(periodLedgers: number): string {
  const days = periodLedgers / LEDGERS_PER_DAY;
  if (days >= 1) {
    if (Number.isInteger(days))
      return days === 1 ? "Cada día" : `Cada ${days} días`;
    return `Aprox. cada ${Math.round(days)} días`;
  }
  const minutes = Math.max(1, Math.round((periodLedgers * 5) / 60));
  if (minutes < 60) return `Cada ${minutes} min (período de prueba)`;
  return `Cada ${Math.round(minutes / 60)} h (período de prueba)`;
}
