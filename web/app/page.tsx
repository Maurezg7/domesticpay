import { LandingStory, type LandingDemo } from "@/components/landing-story";
import { getCreditProfile, getPaymentHistory } from "@/lib/contract";
import { DEMO_WORKER } from "@/lib/demo";
import { stroopsToUsdc } from "@/lib/format";

// The landing shows a real worker and a real payment from the testnet contract,
// never made-up numbers. Re-read every 5 minutes.
export const revalidate = 300;

// Fourth salary of the demo worker: on time, and it repaid an advance in the same transaction.
const DEMO_PAYMENT_INDEX = 3;
const DEMO_PAYMENT_TX =
  "d7e333af9cad6e0b0a3e768e7a1eadec3b9fbda6a8c72ab8e1d9e7d7b9aff4c3";

async function loadDemo(): Promise<LandingDemo | null> {
  try {
    const [profile, history] = await Promise.all([
      getCreditProfile(DEMO_WORKER),
      getPaymentHistory(DEMO_WORKER, DEMO_PAYMENT_INDEX, 1),
    ]);
    const payment = history[0];
    if (!payment) return null;
    // Visual weight of each stream in the 3D scene (display only: the amounts
    // themselves come from the contract and are shown as-is).
    const gross = Number(payment.gross) || 1;
    const share = (part: bigint | number) => Number(part) / gross;
    return {
      worker: DEMO_WORKER,
      readAt: Date.now(),
      score: profile.score,
      tier: profile.tier,
      bars: [
        { label: "Punctuality", bps: profile.punctuality_bps },
        { label: "Tenure", bps: profile.tenure_bps },
        { label: "Repayment", bps: profile.repayment_bps },
        { label: "Savings", bps: profile.savings_bps },
      ],
      payment: {
        gross: stroopsToUsdc(payment.gross),
        repaid: stroopsToUsdc(payment.repaid),
        emergency: stroopsToUsdc(payment.emergency),
        net: stroopsToUsdc(payment.net),
        onTime: payment.on_time,
        txHash: DEMO_PAYMENT_TX,
        shares: {
          repaidShare: share(payment.repaid),
          emergencyShare: share(payment.emergency),
          netShare: share(payment.net),
        },
      },
      history: {
        deposits: profile.total_deposits,
        onTime: profile.on_time_deposits,
        advancesRepaid: profile.advances_repaid,
        totalIncome: stroopsToUsdc(profile.total_income),
        vault: stroopsToUsdc(profile.vault_balance),
      },
    };
  } catch {
    return null;
  }
}

export default async function LandingPage() {
  return <LandingStory demo={await loadDemo()} demoWorker={DEMO_WORKER} />;
}
