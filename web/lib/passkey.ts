// Worker sign-in with a passkey (fingerprint, face or screen lock) through smart-account-kit.
// Each worker gets an OpenZeppelin smart account (`C…`) whose only signer is her passkey.
// Her transactions go through /api/send, where a relayer pays the network fee, so she needs
// no seed phrase, no XLM and no USDC trustline (contract accounts hold the token directly).
//
// The kit runs on @stellar/stellar-sdk 17, while the generated bindings use 16. Each
// DomesticPay call is rebuilt with SDK 17 from the same contract spec, so the kit can sign,
// re-simulate and submit it end to end. This module only runs in the browser: the kit and
// SDK 17 are loaded on demand.

import type { AssembledTransaction, SmartAccountKit } from "smart-account-kit";
import { rpc } from "domesticpay";
import {
  CONTRACT_ID,
  NETWORK_PASSPHRASE,
  PASSKEYS_CONFIGURED,
  RPC_URL,
  SMART_ACCOUNT_WASM_HASH,
  WEBAUTHN_VERIFIER_ADDRESS,
  getReadOnlyClient,
} from "./contract";
import {
  UserFacingError,
  throwIfSimulationError,
  unwrapContractResult,
  type TxStep,
} from "./tx";

const APP_NAME = "DomesticPay";
const PASSKEY_USER_NAME = "DomesticPay worker";

// smart-account-kit error codes (SmartAccountErrorCode) this module translates.
const WALLET_NOT_CONNECTED = 2001;
const WALLET_NOT_FOUND = 2003;
const WALLET_CODE_NOT_ACCEPTED = 2004;
const WALLET_PROVENANCE_UNVERIFIED = 2005;
const WALLET_OWNERSHIP_UNVERIFIED = 2006;
const WALLET_AMBIGUOUS = 2007;
const CREDENTIAL_NOT_FOUND = 3001;
const WEBAUTHN_NOT_SUPPORTED = 4003;
const WEBAUTHN_CANCELLED = 4004;
const TRANSACTION_TIMEOUT = 5004;
const SESSION_EXPIRED = 9001;
const SESSION_INVALID = 9002;

/** The worker functions a passkey account signs (each takes `worker` first). */
export type WorkerMethod =
  | "accept_employment"
  | "decline_employment"
  | "request_advance"
  | "cancel_advance"
  | "set_emergency_fund_ratio"
  | "withdraw_emergency";

export function passkeysSupported(): boolean {
  return (
    PASSKEYS_CONFIGURED &&
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential === "function"
  );
}

// Runs right after the device returns a passkey response, so the UI can move on from
// "confirm with your fingerprint" while the kit submits.
let afterPasskey: (() => void) | null = null;
let kitPromise: Promise<SmartAccountKit> | null = null;

function getKit(): Promise<SmartAccountKit> {
  if (!kitPromise) {
    const pending = (async () => {
      const [{ SmartAccountKit, IndexedDBStorage }, webauthn] = await Promise.all([
        import("smart-account-kit"),
        import("@simplewebauthn/browser"),
      ]);
      return new SmartAccountKit({
        rpcUrl: RPC_URL,
        networkPassphrase: NETWORK_PASSPHRASE,
        accountWasmHash: SMART_ACCOUNT_WASM_HASH,
        webauthnVerifierAddress: WEBAUTHN_VERIFIER_ADDRESS,
        relayerUrl: new URL("/api/send", window.location.origin).toString(),
        storage: new IndexedDBStorage(),
        rpName: APP_NAME,
        webAuthn: {
          startRegistration: async (options) => {
            const response = await webauthn.startRegistration(options);
            afterPasskey?.();
            return response;
          },
          startAuthentication: async (options) => {
            const response = await webauthn.startAuthentication(options);
            afterPasskey?.();
            return response;
          },
        },
      });
    })();
    pending.catch(() => {
      if (kitPromise === pending) kitPromise = null;
    });
    kitPromise = pending;
  }
  return kitPromise;
}

/** Turns kit and WebAuthn failures into readable messages; contract errors pass through. */
function toUserError(error: unknown): unknown {
  const details = (error ?? {}) as { code?: unknown; name?: unknown; message?: unknown };
  const message =
    typeof details.message === "string" ? details.message : String(error ?? "");
  // DomesticPay (or token) error codes are mapped later by lib/errors.ts.
  if (/Error\(Contract,\s*#\d+\)/.test(message)) return error;
  const code = typeof details.code === "number" ? details.code : null;
  if (
    code === WEBAUTHN_CANCELLED ||
    details.name === "NotAllowedError" ||
    /NotAllowedError|timed out or was not allowed/i.test(message)
  ) {
    return new UserFacingError("You cancelled the passkey request.");
  }
  if (code === WEBAUTHN_NOT_SUPPORTED) {
    return new UserFacingError(
      "This browser cannot use passkeys. Try Chrome or Safari, or sign in with Freighter.",
    );
  }
  if (
    code === WALLET_NOT_CONNECTED ||
    code === SESSION_EXPIRED ||
    code === SESSION_INVALID
  ) {
    return new UserFacingError("Your session ended. Sign in again with your passkey.");
  }
  if (code === WALLET_NOT_FOUND || code === CREDENTIAL_NOT_FOUND) {
    return new UserFacingError(
      "We could not find an account for that passkey. Create one first.",
    );
  }
  // On a new device the kit only connects once the public indexer reports how the account
  // was created; for a brand-new account that report can lag behind.
  if (code === WALLET_PROVENANCE_UNVERIFIED) {
    return new UserFacingError(
      "We cannot verify this account from this device yet. Try again later, or open DomesticPay in the browser where you created it.",
    );
  }
  if (
    code === WALLET_CODE_NOT_ACCEPTED ||
    code === WALLET_OWNERSHIP_UNVERIFIED ||
    code === WALLET_AMBIGUOUS
  ) {
    return new UserFacingError(
      "We could not confirm that this passkey controls a DomesticPay account.",
    );
  }
  console.warn("[passkey]", code ?? "", message);
  return error;
}

/**
 * Creates a passkey and deploys the worker's smart account (fee paid by the relayer).
 * `onPasskeyCreated` fires once the device has created the passkey, before deployment.
 */
export async function createPasskeyAccount(
  onPasskeyCreated: () => void,
): Promise<string> {
  afterPasskey = onPasskeyCreated;
  try {
    const kit = await getKit();
    const created = await kit.createWallet(APP_NAME, PASSKEY_USER_NAME, {
      autoSubmit: true,
    });
    if (created.submitResult && !created.submitResult.success) {
      throw created.submitResult.error;
    }
    return created.contractId;
  } catch (error) {
    throw toUserError(error);
  } finally {
    afterPasskey = null;
  }
}

/** Signs in with an existing passkey (the device shows its passkey picker). */
export async function connectPasskeyAccount(): Promise<string> {
  try {
    const kit = await getKit();
    const connected = await kit.connectWallet({ prompt: true });
    if (!connected) {
      throw new UserFacingError(
        "We could not find an account for that passkey. Create one first.",
      );
    }
    return connected.contractId;
  } catch (error) {
    throw toUserError(error);
  }
}

/** Silent restore from the stored session; never prompts. */
export async function restorePasskeyAccount(): Promise<string | null> {
  if (!passkeysSupported()) return null;
  try {
    const kit = await getKit();
    const restored = await kit.connectWallet();
    return restored?.contractId ?? null;
  } catch {
    return null;
  }
}

export async function disconnectPasskeyAccount(): Promise<void> {
  try {
    const kit = await getKit();
    await kit.disconnect();
  } catch {
    // Nothing stored.
  }
}

type MethodCall = (
  args: Record<string, unknown>,
) => Promise<AssembledTransaction<unknown>>;

let specEntries: string[] | null = null;

/** Builds and simulates the call with SDK 17 (no source account: the relayer provides it). */
async function buildCall(
  method: WorkerMethod,
  args: Record<string, unknown>,
): Promise<AssembledTransaction<unknown>> {
  const { contract } = await import("@stellar/stellar-sdk");
  specEntries ??= getReadOnlyClient().spec.entries.map((entry) =>
    entry.toXDR("base64"),
  );
  const client = new contract.Client(new contract.Spec(specEntries), {
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
  });
  return (client as unknown as Record<WorkerMethod, MethodCall>)[method](args);
}

async function waitForConfirmation(hash: string): Promise<void> {
  const result = await new rpc.Server(RPC_URL).pollTransaction(hash, {
    attempts: 30,
  });
  if (result.status === rpc.Api.GetTransactionStatus.SUCCESS) return;
  if (result.status === rpc.Api.GetTransactionStatus.FAILED) {
    throw new UserFacingError("The network rejected the operation.");
  }
  throw new UserFacingError(
    "The operation is taking longer than usual. Check it on stellar.expert in a minute.",
  );
}

/** Signs a worker call with the passkey and submits it through the fee-sponsoring relay. */
export async function invokeWithPasskey(
  method: WorkerMethod,
  args: Record<string, unknown>,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  onStep("preparing");
  try {
    const [kit, tx] = await Promise.all([getKit(), buildCall(method, args)]);
    // Surface contract errors before asking for the passkey.
    throwIfSimulationError(tx);
    unwrapContractResult<unknown>(tx.result);
    onStep("signing");
    afterPasskey = () => onStep("sending");
    const result = await kit.signAndSubmit(tx);
    if (result.success) return { hash: result.hash };
    if (result.hash && result.error.code === TRANSACTION_TIMEOUT) {
      await waitForConfirmation(result.hash);
      return { hash: result.hash };
    }
    throw result.error;
  } catch (error) {
    throw toUserError(error);
  } finally {
    afterPasskey = null;
  }
}
