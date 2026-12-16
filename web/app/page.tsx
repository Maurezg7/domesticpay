import { LandingStory, type LandingDemo } from "@/components/landing-story";
import { getCreditProfile, getPaymentHistory } from "@/lib/contract";
import { stroopsToUsdc } from "@/lib/format";

// The landing shows a real worker and a real payment from the testnet contract,
// never made-up numbers. Re-read every 5 minutes.
export const revalidate = 300;

const DEMO_WORKER = "GAKYEERF36KXYZ5V5NXF5NKEZ4CGPDWNBEYYZUTKRSSEJ5P5KQTALPFJ";
// Third salary of the demo worker: it repaid an advance in the same transaction.
const DEMO_PAYMENT_INDEX = 2;
const DEMO_PAYMENT_TX =
  "4935521801c10ae8a5a8473474b41e2d5aeeaf6c83daaa131216d2d551075055";

async function loadDemo(): Promise<LandingDemo | null> {
  try {
    const [profile, history] = await Promise.all([
      getCreditProfile(DEMO_WORKER),
      getPaymentHistory(DEMO_WORKER, DEMO_PAYMENT_INDEX, 1),
    ]);
    const payment = history[0];
    if (!payment) return null;
    return {
      worker: DEMO_WORKER,
      score: profile.score,
      tier: profile.tier,
      bars: [
        { label: "Puntualidad", bps: profile.punctuality_bps },
        { label: "Antigüedad", bps: profile.tenure_bps },
        { label: "Repago", bps: profile.repayment_bps },
        { label: "Ahorro", bps: profile.savings_bps },
      ],
      payment: {
        gross: stroopsToUsdc(payment.gross),
        repaid: stroopsToUsdc(payment.repaid),
        emergency: stroopsToUsdc(payment.emergency),
        net: stroopsToUsdc(payment.net),
        onTime: payment.on_time,
        txHash: DEMO_PAYMENT_TX,
      },
    };
  } catch {
    return null;
  }
}

export default async function LandingPage() {
  return <LandingStory demo={await loadDemo()} />;
}
