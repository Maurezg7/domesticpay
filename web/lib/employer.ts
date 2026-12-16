import {
  Account,
  Address,
  BASE_FEE,
  Client,
  Contract,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "domesticpay";
import type { Advance, Employment, PaymentRecord } from "domesticpay";
import {
  CONTRACT_ID,
  NETWORK,
  NETWORK_PASSPHRASE,
  RPC_URL,
  USDC_CONTRACT_ID,
  getReadOnlyClient,
  isValidStellarAddress,
} from "./contract";
import {
  isUserRejection,
  signAuthEntryWithWallet,
  signTransactionWithWallet,
} from "./wallet";
import { contractErrorMessage, getContractErrorCode } from "./errors";

export const LEDGERS_PER_DAY = 17_280;
export const HISTORY_PAGE_SIZE = 50;

export type TxStep = "preparing" | "signing" | "sending";

type AssembledTxLike = {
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

function throwIfSimulationError(assembled: { simulation?: unknown }): void {
  const simulation = assembled.simulation;
  if (simulation && typeof simulation === "object") {
    const error = (simulation as { error?: unknown }).error;
    if (typeof error === "string" && error) {
      throw new Error(error);
    }
  }
}

function unwrapContractResult<T>(raw: unknown): T {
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

/** Builds a signing client for the connected employer wallet. */
export function createEmployerClient(employer: string): Client {
  return new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: employer,
    signTransaction: (xdr, opts) =>
      signTransactionWithWallet(xdr, {
        ...opts,
        networkPassphrase: NETWORK_PASSPHRASE,
        address: employer,
      }),
    signAuthEntry: (authEntry, opts) =>
      signAuthEntryWithWallet(authEntry, {
        ...opts,
        networkPassphrase: NETWORK_PASSPHRASE,
        address: employer,
      }),
  });
}

async function submitTx<T>(
  assembledPromise: Promise<AssembledTxLike>,
  employer: string,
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
        address: employer,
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

export async function registerEmployment(
  employer: string,
  worker: string,
  salary: bigint,
  periodLedgers: number,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  const client = createEmployerClient(employer);
  const { hash } = await submitTx<void>(
    client.register_employment({
      employer,
      worker,
      salary,
      period_ledgers: periodLedgers,
    }) as unknown as Promise<AssembledTxLike>,
    employer,
    onStep,
  );
  return { hash };
}

export async function paySalary(
  employer: string,
  worker: string,
  amount: bigint,
  onStep: (step: TxStep) => void,
): Promise<{ record: PaymentRecord; hash: string }> {
  const client = createEmployerClient(employer);
  const { value, hash } = await submitTx<PaymentRecord>(
    client.deposit_salary({ employer, worker, amount }) as unknown as Promise<AssembledTxLike>,
    employer,
    onStep,
  );
  return { record: value, hash };
}

export async function approveAdvance(
  employer: string,
  worker: string,
  onStep: (step: TxStep) => void,
): Promise<{ advance: Advance; hash: string }> {
  const client = createEmployerClient(employer);
  const { value, hash } = await submitTx<Advance>(
    client.approve_advance({ employer, worker }) as unknown as Promise<AssembledTxLike>,
    employer,
    onStep,
  );
  return { advance: value, hash };
}

export async function rejectAdvance(
  employer: string,
  worker: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  const client = createEmployerClient(employer);
  const { hash } = await submitTx<void>(
    client.reject_advance({ employer, worker }) as unknown as Promise<AssembledTxLike>,
    employer,
    onStep,
  );
  return { hash };
}

/** Simulates `deposit_salary` to preview the split. Never signs or sends. */
export async function simulateDepositSalary(
  employer: string,
  worker: string,
  amount: bigint,
): Promise<PaymentRecord> {
  const tx = await getReadOnlyClient().deposit_salary({
    employer,
    worker,
    amount,
  });
  throwIfSimulationError(tx);
  return unwrapContractResult<PaymentRecord>(tx.result);
}

export async function fetchEmployment(
  employer: string,
  worker: string,
): Promise<Employment | null> {
  try {
    const tx = await getReadOnlyClient().get_employment({ employer, worker });
    return tx.result ?? null;
  } catch {
    return null;
  }
}

export async function fetchAdvance(
  employer: string,
  worker: string,
): Promise<Advance | null> {
  try {
    const tx = await getReadOnlyClient().get_advance({ employer, worker });
    return tx.result ?? null;
  } catch {
    return null;
  }
}

export async function fetchWorkerHistory(
  worker: string,
): Promise<PaymentRecord[]> {
  const client = getReadOnlyClient();
  const countTx = await client.get_payment_count({ worker });
  const count = Number(countTx.result ?? 0);
  const records: PaymentRecord[] = [];
  for (let start = 0; start < count; start += HISTORY_PAGE_SIZE) {
    const page = await client.get_history({
      worker,
      start,
      limit: HISTORY_PAGE_SIZE,
    });
    records.push(...(page.result ?? []));
  }
  // Newest payments first.
  return records.reverse();
}

/** Reads the USDC balance of a wallet by simulating the SAC `balance` call. */
export async function getUsdcBalance(address: string): Promise<bigint> {
  if (!USDC_CONTRACT_ID || !isValidStellarAddress(address)) return 0n;
  const server = new rpc.Server(RPC_URL);
  const token = new Contract(USDC_CONTRACT_ID);
  const account = new Account(address, "0");
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      token.call(
        "balance",
        new Address(address).toScVal(),
      ),
    )
    .setTimeout(30)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) return 0n;
  const retval = simulation.result?.retval;
  if (!retval) return 0n;
  const native = scValToNative(retval);
  return typeof native === "bigint" ? native : BigInt(native);
}

export function txExplorerUrl(hash: string): string {
  return `https://stellar.expert/explorer/${NETWORK}/tx/${hash}`;
}

export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function actionErrorMessage(error: unknown): string {
  if (getContractErrorCode(error) !== null) {
    return contractErrorMessage(error);
  }
  if (isUserRejection(error)) {
    return "Cancelaste la operación en tu billetera.";
  }
  const message = (
    error instanceof Error ? error.message : String(error ?? "")
  ).toLowerCase();
  if (
    message.includes("not connected") ||
    message.includes("is not available") ||
    message.includes("not installed")
  ) {
    return "No encontramos Freighter. Instalá la billetera y recargá la página.";
  }
  return contractErrorMessage(error);
}
