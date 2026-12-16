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
import {
  createSigningClient,
  submitTx,
  type AssembledTxLike,
  type TxStep,
} from "./tx";

// Worker app (Freighter version). Every number shown comes from the contract
// (simulated getters) or from the token balance; nothing is computed here.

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

export async function requestAdvance(
  worker: string,
  employer: string,
  amount: bigint,
  onStep: (step: TxStep) => void,
): Promise<{ advance: Advance; hash: string }> {
  const client = createSigningClient(worker);
  const { value, hash } = await submitTx<Advance>(
    client.request_advance({
      worker,
      employer,
      amount,
    }) as unknown as Promise<AssembledTxLike>,
    worker,
    onStep,
  );
  return { advance: value, hash };
}

export async function cancelAdvance(
  worker: string,
  employer: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  const client = createSigningClient(worker);
  const { hash } = await submitTx<void>(
    client.cancel_advance({
      worker,
      employer,
    }) as unknown as Promise<AssembledTxLike>,
    worker,
    onStep,
  );
  return { hash };
}

export async function setEmergencyRatio(
  worker: string,
  ratioBps: number,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  const client = createSigningClient(worker);
  const { hash } = await submitTx<void>(
    client.set_emergency_fund_ratio({
      worker,
      ratio_bps: ratioBps,
    }) as unknown as Promise<AssembledTxLike>,
    worker,
    onStep,
  );
  return { hash };
}

export async function withdrawEmergency(
  worker: string,
  amount: bigint,
  onStep: (step: TxStep) => void,
): Promise<{ remaining: bigint; hash: string }> {
  const client = createSigningClient(worker);
  const { value, hash } = await submitTx<bigint>(
    client.withdraw_emergency({
      worker,
      amount,
    }) as unknown as Promise<AssembledTxLike>,
    worker,
    onStep,
  );
  return { remaining: BigInt(value ?? 0), hash };
}

export async function acceptEmployment(
  worker: string,
  employer: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  const client = createSigningClient(worker);
  const { hash } = await submitTx<void>(
    client.accept_employment({
      worker,
      employer,
    }) as unknown as Promise<AssembledTxLike>,
    worker,
    onStep,
  );
  return { hash };
}

export async function declineEmployment(
  worker: string,
  employer: string,
  onStep: (step: TxStep) => void,
): Promise<{ hash: string }> {
  const client = createSigningClient(worker);
  const { hash } = await submitTx<void>(
    client.decline_employment({
      worker,
      employer,
    }) as unknown as Promise<AssembledTxLike>,
    worker,
    onStep,
  );
  return { hash };
}
