import { Client, networks, StrKey } from "domesticpay";
import type { CreditProfile, PaymentRecord } from "domesticpay";

// Public, read-only configuration. No secret keys belong here.
export const NETWORK = process.env.NEXT_PUBLIC_NETWORK ?? "testnet";
export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
export const NETWORK_PASSPHRASE =
  process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE ??
  networks.testnet.networkPassphrase;
export const CONTRACT_ID =
  process.env.NEXT_PUBLIC_DOMESTICPAY_CONTRACT_ID ??
  networks.testnet.contractId;
// Circle testnet USDC (Stellar Asset Contract), the token fixed in the testnet deployment
// (deployments/testnet.json). Other networks must set NEXT_PUBLIC_USDC_CONTRACT_ID.
const TESTNET_USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const USDC_CONTRACT_ID =
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ID ??
  (NETWORK === "testnet" ? TESTNET_USDC_SAC : "");
export const EXPLORER_CONTRACT_URL = `https://stellar.expert/explorer/${NETWORK}/contract/${CONTRACT_ID}`;

let readOnlyClient: Client | null = null;

/** Lazy read-only client: every call is a simulation and never signs. */
export function getReadOnlyClient(): Client {
  if (!readOnlyClient) {
    readOnlyClient = new Client({
      contractId: CONTRACT_ID,
      networkPassphrase: NETWORK_PASSPHRASE,
      rpcUrl: RPC_URL,
    });
  }
  return readOnlyClient;
}

export function isValidStellarAddress(address: string): boolean {
  return StrKey.isValidEd25519PublicKey(address);
}

/** Reads the public credit passport by simulating `get_credit_profile`. */
export async function getCreditProfile(worker: string): Promise<CreditProfile> {
  const tx = await getReadOnlyClient().get_credit_profile({ worker });
  return tx.result;
}

/** Reads one page of a worker's payment history by simulating `get_history`. */
export async function getPaymentHistory(
  worker: string,
  start: number,
  limit: number,
): Promise<PaymentRecord[]> {
  const tx = await getReadOnlyClient().get_history({ worker, start, limit });
  return tx.result;
}
