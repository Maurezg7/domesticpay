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

// Worker passkey accounts: OpenZeppelin smart accounts (stellar-accounts v0.8.0) signed by a
// WebAuthn verifier. Testnet values from github.com/stellar/smart-account-kit
// (docs/deployments-*.md), checked on-chain on 2026-12-18. Other networks must set both.
const TESTNET_SMART_ACCOUNT_WASM_HASH =
  "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const TESTNET_WEBAUTHN_VERIFIER = "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";

/** A well-formed override wins; an empty or placeholder value falls back to the testnet one. */
function passkeySetting(
  value: string | undefined,
  isValid: (candidate: string) => boolean,
  testnetValue: string,
): string {
  const candidate = value?.trim() ?? "";
  if (isValid(candidate)) return candidate;
  return NETWORK === "testnet" ? testnetValue : "";
}

export const SMART_ACCOUNT_WASM_HASH = passkeySetting(
  process.env.NEXT_PUBLIC_SMART_ACCOUNT_WASM_HASH?.toLowerCase(),
  (candidate) => /^[0-9a-f]{64}$/.test(candidate),
  TESTNET_SMART_ACCOUNT_WASM_HASH,
);
export const WEBAUTHN_VERIFIER_ADDRESS = passkeySetting(
  process.env.NEXT_PUBLIC_WEBAUTHN_VERIFIER_ADDRESS,
  (candidate) => StrKey.isValidContract(candidate),
  TESTNET_WEBAUTHN_VERIFIER,
);
export const PASSKEYS_CONFIGURED = Boolean(
  SMART_ACCOUNT_WASM_HASH && WEBAUTHN_VERIFIER_ADDRESS,
);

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

/** An account (`G…`, e.g. Freighter) or a contract (`C…`, e.g. a passkey smart account). */
export function isValidStellarAddress(address: string): boolean {
  return (
    StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address)
  );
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
