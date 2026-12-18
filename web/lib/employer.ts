import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  contract,
  rpc,
  scValToNative,
} from "domesticpay";
import type { Advance, Employment, PaymentRecord } from "domesticpay";
import {
  NETWORK_PASSPHRASE,
  RPC_URL,
  USDC_CONTRACT_ID,
  getReadOnlyClient,
  isValidStellarAddress,
} from "./contract";
import {
  createSigningClient,
  submitTx,
  throwIfSimulationError,
  unwrapContractResult,
  type AssembledTxLike,
  type TxStep,
} from "./tx";

export {
  actionErrorMessage,
  shortAddress,
  txExplorerUrl,
  type TxStep,
} from "./tx";
import { LEDGERS_PER_DAY } from "./format";

/** Builds a signing client for the connected employer wallet. */
export const createEmployerClient = createSigningClient;

export { LEDGERS_PER_DAY };
export const HISTORY_PAGE_SIZE = 50;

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
    client.deposit_salary({
      employer,
      worker,
      amount,
    }) as unknown as Promise<AssembledTxLike>,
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
    client.approve_advance({
      employer,
      worker,
    }) as unknown as Promise<AssembledTxLike>,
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
    client.reject_advance({
      employer,
      worker,
    }) as unknown as Promise<AssembledTxLike>,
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
  // Any source works for a read-only simulation; a smart account (`C…`) cannot be one.
  const account = new Account(contract.NULL_ACCOUNT, "0");
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(token.call("balance", new Address(address).toScVal()))
    .setTimeout(30)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) return 0n;
  const retval = simulation.result?.retval;
  if (!retval) return 0n;
  const native = scValToNative(retval);
  return typeof native === "bigint" ? native : BigInt(native);
}
