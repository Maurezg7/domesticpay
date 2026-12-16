// Maps the DomesticPay contract `Error` enum (contracts/domesticpay/src/errors.rs)
// to user-friendly Spanish messages.
export const CONTRACT_ERRORS: Record<number, string> = {
  1: "El monto no es válido. Tiene que ser mayor a cero.",
  2: "El período de pago no es válido.",
  3: "El empleador y la trabajadora no pueden ser la misma persona.",
  4: "Ya existe una relación laboral registrada con esta persona.",
  5: "No encontramos una relación laboral entre estas dos personas.",
  6: "Esta relación laboral está inactiva.",
  7: "El porcentaje para el fondo de emergencia está fuera del rango permitido.",
  8: "Ya hay un adelanto pendiente o activo con este empleador.",
  9: "No hay un adelanto pendiente para procesar.",
  10: "El monto supera tu límite de adelanto disponible.",
  11: "Todavía no tienes historial suficiente para pedir un adelanto.",
  12: "No tienes saldo suficiente en tu fondo de emergencia.",
  13: "La configuración del contrato no es válida.",
};

const GENERIC_ERROR =
  "No pudimos completar la operación. Inténtalo de nuevo en unos minutos.";

/** Extracts the numeric contract error code from an RPC / SDK error, if present. */
export function getContractErrorCode(error: unknown): number | null {
  const message =
    error instanceof Error ? error.message : String(error ?? "");
  const match = message.match(/Error\(Contract,\s*#(\d+)\)/);
  if (!match) return null;
  const code = Number(match[1]);
  return Number.isInteger(code) ? code : null;
}

/** Turns any thrown error into a readable Spanish message. */
export function contractErrorMessage(error: unknown): string {
  const code = getContractErrorCode(error);
  if (code !== null && CONTRACT_ERRORS[code]) {
    return CONTRACT_ERRORS[code];
  }
  return GENERIC_ERROR;
}
