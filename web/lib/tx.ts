import { Client, StrKey, type xdr } from "domesticpay";
import { CONTRACT_ID, NETWORK, NETWORK_PASSPHRASE, RPC_URL } from "./contract";
import {
  isUserRejection,
  signAuthEntryWithWallet,
  signTransactionWithWallet,
} from "./wallet";
import {
  FOREIGN_CONTRACT_ERROR,
  contractErrorMessage,
  getContractErrorCode,
} from "./errors";

// Shared signing flow for every wallet action (employer and worker):
// simulate -> surface contract errors -> sign in the wallet -> send.

export type TxStep = "preparing" | "signing" | "sending";

/** An error whose message is already written for the person using the app. */
export class UserFacingError extends Error {
  override name = "UserFacingError";
}

export type AssembledTxLike = {
  result: unknown;
  simulation?: { error?: string };
  signAndSend: (options?: {
    signTransaction?: (
      xdr: string,
      opts?: {
        networkPassphrase?: string;
        address?: string;
        submit?: boolean;
        submitUrl?: string;
      },
    ) => Promise<{ signedTxXdr: string; signerAddress?: string }>;
  }) => Promise<{
    result: unknown;
    sendTransactionResponse?: { hash?: string };
    getTransactionResponse?: { txHash?: string };
  }>;
};

type DiagnosticEventLike = {
  event: () => {
    contractId: () => Buffer | null | undefined;
    body: () => { v0: () => { topics: () => xdr.ScVal[] } };
  };
};

/**
 * The RPC error string is only "HostError: Error(Contract, #N)", and the USDC token's
 * codes collide with ours. The first "error" diagnostic event names the contract that
 * actually failed.
 */
function failingContract(events: unknown): string | null {
  if (!Array.isArray(events)) return null;
  for (const item of events as DiagnosticEventLike[]) {
    try {
      const event = item.event();
      const topics = event.body().v0().topics();
      const first = topics[0];
      if (first?.switch().name !== "scvSymbol" || first.sym().toString() !== "error") continue;
      const id = event.contractId();
      return id ? StrKey.encodeContract(id) : null;
    } catch {
      continue;
    }
  }
  return null;
}

export function throwIfSimulationError(assembled: { simulation?: unknown }): void {
  const simulation = assembled.simulation;
  if (simulation && typeof simulation === "object") {
    const { error, events } = simulation as { error?: unknown; events?: unknown };
    if (typeof error === "string" && error) {
      const origin = failingContract(events);
      const foreign = origin !== null && origin !== CONTRACT_ID;
      throw new Error(foreign ? `${error} ${FOREIGN_CONTRACT_ERROR}` : error);
    }
  }
}

export function unwrapContractResult<T>(raw: unknown): T {
  if (raw && typeof raw === "object") {
    const value = raw as {
      isErr?: () => boolean;
      isOk?: () => boolean;
      unwrap?: () => T;
      unwrapErr?: () => { message?: string };
    };
    if (typeof value.isErr === "function" && value.isErr()) {
      const error = value.unwrapErr?.();
      throw new Error(error?.message || "Contract call failed");
    }
    if (
      typeof value.isOk === "function" &&
      value.isOk() &&
      typeof value.unwrap === "function"
    ) {
      return value.unwrap();
    }
  }
  return raw as T;
}

/** Builds a client that signs with the connected wallet at `signer`. */
export function createSigningClient(signer: string): Client {
  return new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: signer,
    signTransaction: (xdr, opts) =>
      signTransactionWithWallet(xdr, {
        ...opts,
        networkPassphrase: NETWORK_PASSPHRASE,
        address: signer,
      }),
    signAuthEntry: (authEntry, opts) =>
      signAuthEntryWithWallet(authEntry, {
        ...opts,
        networkPassphrase: NETWORK_PASSPHRASE,
        address: signer,
      }),
  });
}

export async function submitTx<T>(
  assembledPromise: Promise<AssembledTxLike>,
  signer: string,
  onStep: (step: TxStep) => void,
): Promise<{ value: T; hash: string }> {
  onStep("preparing");
  const assembled = await assembledPromise;
  // Surface contract errors before asking the wallet to sign.
  throwIfSimulationError(assembled);
  unwrapContractResult<unknown>(assembled.result);
  onStep("signing");
  const sent = await assembled.signAndSend({
    signTransaction: async (xdr, opts) => {
      const signed = await signTransactionWithWallet(xdr, {
        ...opts,
        networkPassphrase: NETWORK_PASSPHRASE,
        address: signer,
      });
      onStep("sending");
      return signed;
    },
  });
  const value = unwrapContractResult<T>(sent.result);
  const hash =
    sent.sendTransactionResponse?.hash ??
    sent.getTransactionResponse?.txHash ??
    "";
  return { value, hash };
}

export function txExplorerUrl(hash: string): string {
  return `https://stellar.expert/explorer/${NETWORK}/tx/${hash}`;
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function actionErrorMessage(error: unknown): string {
  if (error instanceof UserFacingError) {
    return error.message;
  }
  if (getContractErrorCode(error) !== null) {
    return contractErrorMessage(error);
  }
  if (isUserRejection(error)) {
    return "You cancelled the operation in your wallet.";
  }
  const message = (
    error instanceof Error ? error.message : String(error ?? "")
  ).toLowerCase();
  if (
    message.includes("not connected") ||
    message.includes("is not available") ||
    message.includes("not installed")
  ) {
    return "We could not find Freighter. Install the wallet and reload the page.";
  }
  return contractErrorMessage(error);
}
