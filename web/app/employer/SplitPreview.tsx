import type { PaymentRecord } from "domesticpay";
import { formatUsdc } from "@/lib/format";

type SplitAmounts = Pick<PaymentRecord, "gross" | "repaid" | "emergency" | "net">;

/**
 * Simple three-amount view of the split returned by `deposit_salary`.
 * Kept intentionally lightweight so it can be replaced by the 3D split-layers
 * component later without touching the employer panel logic.
 */
export function SplitPreview({
  record,
  compact = false,
}: {
  record: SplitAmounts;
  compact?: boolean;
}) {
  const layers = [
    {
      key: "repaid",
      label: "Adelanto descontado",
      hint: "Se cobra solo en este pago",
      amount: record.repaid,
      box: "border-tinta/10 bg-hueso text-tinta",
      dot: "bg-tinta",
    },
    {
      key: "emergency",
      label: "Fondo de emergencia",
      hint: "Se guarda para tu trabajadora",
      amount: record.emergency,
      box: "border-coral/30 bg-coral/10 text-tinta",
      dot: "bg-coral",
    },
    {
      key: "net",
      label: "Le llega a tu trabajadora",
      hint: "Transferencia neta",
      amount: record.net,
      box: "border-tinta bg-tinta text-hueso",
      dot: "bg-hueso",
    },
  ];

  return (
    <div
      className="space-y-3"
      aria-label={`Desglose del pago de ${formatUsdc(record.gross)}`}
    >
      {!compact && (
        <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-tinta/10 bg-hueso px-4 py-3">
          <span className="text-sm font-medium text-tinta/70">Sueldo</span>
          <span className="text-lg font-bold tabular-nums text-tinta">
            {formatUsdc(record.gross)}
          </span>
        </div>
      )}
      <div className="flex flex-col gap-2">
        {layers.map((layer) => (
          <div
            key={layer.key}
            className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${layer.box}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${layer.dot}`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold">{layer.label}</p>
                {!compact && (
                  <p className="text-xs opacity-70">{layer.hint}</p>
                )}
              </div>
            </div>
            <span className="whitespace-nowrap text-base font-bold tabular-nums">
              {formatUsdc(layer.amount)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
