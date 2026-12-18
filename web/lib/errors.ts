// Maps the DomesticPay contract `Error` enum (contracts/domesticpay/src/errors.rs)
// to user-friendly messages.
export const CONTRACT_ERRORS: Record<number, string> = {
  1: "That amount is not valid. It must be greater than zero.",
  2: "That pay period is not valid.",
  3: "The employer and the worker cannot be the same account.",
  4: "You already have an employment registered with this person.",
  5: "We could not find an employment between these two accounts.",
  6: "This employment is inactive.",
  7: "The emergency fund percentage is outside the allowed range.",
  8: "There is already a pending or active advance with this employer.",
  9: "There is no pending advance to process.",
  10: "The amount is above your available advance limit.",
  11: "You do not have enough history to request an advance yet.",
  12: "Your emergency fund does not have enough balance.",
  13: "The contract configuration is not valid.",
  14: "The worker has not accepted this employment yet. Ask them to accept it from their app.",
  15: "This worker has too many pending offers. Ask them to accept or decline one.",
  16: "There is no pending offer from this employer.",
};

const GENERIC_ERROR =
  "We could not complete the operation. Please try again in a few minutes.";

// The USDC Stellar Asset Contract reports its own `Error(Contract, #N)` codes, which collide
// with ours (SAC #10 is an insufficient balance, not our AdvanceLimitExceeded). A failed
// token transfer leaves these markers in the host's diagnostic log.
const TOKEN_ERRORS: Record<number, string> = {
  10: "You do not have enough USDC in your wallet for this operation.",
  13: "The receiving account cannot hold USDC yet (missing trustline).",
};

/** Appended by lib/tx.ts when the failing contract is not DomesticPay (the USDC token). */
export const FOREIGN_CONTRACT_ERROR = "[foreign-contract-error]";

function isTokenError(message: string): boolean {
  return (
    message.includes(FOREIGN_CONTRACT_ERROR) ||
    message.includes("resulting balance is not within the allowed range") ||
    message.includes("trustline entry is missing") ||
    /contract call failed[^\n]*\btransfer\b/.test(message)
  );
}

/** Extracts the numeric contract error code from an RPC / SDK error, if present. */
export function getContractErrorCode(error: unknown): number | null {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const match = message.match(/Error\(Contract,\s*#(\d+)\)/);
  if (!match) return null;
  const code = Number(match[1]);
  return Number.isInteger(code) ? code : null;
}

/** Turns any thrown error into a readable message. */
export function contractErrorMessage(error: unknown): string {
  const code = getContractErrorCode(error);
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (code !== null && isTokenError(message)) {
    return TOKEN_ERRORS[code] ?? GENERIC_ERROR;
  }
  if (code !== null && CONTRACT_ERRORS[code]) {
    return CONTRACT_ERRORS[code];
  }
  return GENERIC_ERROR;
}
