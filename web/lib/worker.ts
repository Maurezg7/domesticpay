import type {
  Advance,
  Config,
  CreditProfile,
  Employment,
  PaymentRecord,
} from "domesticpay";
import { getReadOnlyClient } from "./contract";
import {
  fetchAdvance,
  fetchEmployment,
  fetchWorkerHistory,
  getUsdcBalance,
} from "./employer";
import type { WorkerMethod } from "./passkey";
import {
  createSigningClient,
  submitTx,
  type AssembledTxLike,
  type TxStep,
} from "./tx";

// Worker app. Every number shown comes from the contract (simulated getters) or from the
// token balance; nothing is computed here.

export type EmployerLink = {
  employer: string;
  employment: Employment | null;
  advance: Advance | null;
  /** Max advance the contract allows right now (`get_credit_limit`), in stroops. */
  creditLimit: bigint;
};

/** An employer's offer waiting for the worker's answer (`get_pending_employers`). */
export type EmploymentOffer = {
  employer: string;
  employment: Employment | null;
};

export type WorkerOverview = {
  profile: CreditProfile;
  config: Config;
  ratioBps: number;
  vault: bigint;
  wallet: bigint;
  employers: EmployerLink[];
  offers: EmploymentOffer[];
  history: PaymentRecord[];
};

async function readCreditLimit(
  worker: string,
  employer: string,
): Promise<bigint> {
  try {
    const tx = await getReadOnlyClient().get_credit_limit({ worker, employer });
    return BigInt(tx.result ?? 0);
  } catch {
    return 0n;
  }
}

export async function fetchWorkerOverview(
  worker: string,
): Promise<WorkerOverview> {
  const client = getReadOnlyClient();
  const [
    profile,
    config,
    ratio,
    vault,
    employersTx,
    pendingTx,
    wallet,
    history,
  ] = await Promise.all([
    client.get_credit_profile({ worker }),
    client.get_config(),
    client.get_ratio({ worker }),
    client.get_vault_balance({ worker }),
    client.get_employers({ worker }),
    client.get_pending_employers({ worker }),
    getUsdcBalance(worker),
    fetchWorkerHistory(worker),
  ]);
  const offers = await Promise.all(
    (pendingTx.result ?? []).map(async (employer) => ({
      employer,
      employment: await fetchEmployment(employer, worker),
    })),
  );
  const employers = await Promise.all(
    (employersTx.result ?? []).map(async (employer) => {
      const [employment, advance, creditLimit] = await Promise.all([
        fetchEmployment(employer, worker),
        fetchAdvance(employer, worker),
        readCreditLimit(worker, employer),
      ]);
      return { employer, employment, advance, creditLimit };
    }),
  );
  return {
    profile: profile.result,
    config: config.result,
    ratioBps: Number(ratio.result),
    vault: BigInt(vault.result ?? 0),
    wallet,
    employers,
    offers,
    history,
  };
}

/** Who is signed in to the worker app, and how she signs. */
export type WorkerSession = {
  kind: "wallet" | "passkey";
  address: string;
};

type WorkerCall = (args: Record<string, unknown>) => Promise<unknown>;

/**
 * Runs a worker call signed by her Freighter wallet (classic account) or by her passkey
 * smart account (fee paid by the relayer). Either way the contract checks `worker.require_auth()`.
 */
async function asWorker(
  session: WorkerSession,
  method: WorkerMethod,
  args: Record<string, unknown>,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  if (session.kind === "passkey") {
    const { invokeWithPasskey } = await import("./passkey");
    return invokeWithPasskey(method, args, onStep);
  }
  const client = createSigningClient(session.address);
  const call = (client as unknown as Record<WorkerMethod, WorkerCall>)[method];
  const { hash } = await submitTx<unknown>(
    call.call(client, args) as Promise<AssembledTxLike>,
    session.address,
    onStep,
  );
  return { hash };
}

export function requestAdvance(
  session: WorkerSession,
  employer: string,
  amount: bigint,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  return asWorker(
    session,
    "request_advance",
    { worker: session.address, employer, amount },
    onStep,
  );
}

export function cancelAdvance(
  session: WorkerSession,
  employer: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  return asWorker(
    session,
    "cancel_advance",
    { worker: session.address, employer },
    onStep,
  );
}

export function setEmergencyRatio(
  session: WorkerSession,
  ratioBps: number,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  return asWorker(
    session,
    "set_emergency_fund_ratio",
    { worker: session.address, ratio_bps: ratioBps },
    onStep,
  );
}

export function withdrawEmergency(
  session: WorkerSession,
  amount: bigint,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  return asWorker(
    session,
    "withdraw_emergency",
    { worker: session.address, amount },
    onStep,
  );
}

export function acceptEmployment(
  session: WorkerSession,
  employer: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  return asWorker(
    session,
    "accept_employment",
    { worker: session.address, employer },
    onStep,
  );
}

export function declineEmployment(
  session: WorkerSession,
  employer: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  return asWorker(
    session,
    "decline_employment",
    { worker: session.address, employer },
    onStep,
  );
}
