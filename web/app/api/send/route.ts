// Fee-sponsoring relay for worker passkey accounts (see lib/passkey.ts).
//
// The browser posts { func, auth }: one host function and its signed authorization entry,
// as smart-account-kit's RelayerClient sends them. This route sponsors only
//   1. DomesticPay calls a worker makes about herself, authorized by her passkey smart
//      account (accept or decline an offer, request or cancel an advance, change or withdraw
//      her emergency fund), and
//   2. the deployment of a new passkey smart account (pinned WASM, one WebAuthn signer,
//      no policies, deployed through the kit's shared deployer).
// It simulates the call with the signed authorization (so a bad signature or a contract
// error never reaches the relayer), then forwards it to OpenZeppelin Channels, which builds
// the envelope from its channel accounts and pays the fee. The API key never leaves the server.

import {
  Account,
  Address,
  BASE_FEE,
  Keypair,
  Operation,
  StrKey,
  TransactionBuilder,
  contract,
  hash,
  rpc,
  xdr,
} from "domesticpay";
import {
  CONTRACT_ID,
  NETWORK,
  NETWORK_PASSPHRASE,
  RPC_URL,
  SMART_ACCOUNT_WASM_HASH,
  WEBAUTHN_VERIFIER_ADDRESS,
} from "@/lib/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The relayer answers once the transaction is confirmed (usually 5–15 s).
export const maxDuration = 60;

// An empty RELAYER_URL counts as unset: testnet then uses the public Channels service.
const RELAYER_URL = (
  process.env.RELAYER_URL?.trim() ||
  (NETWORK === "testnet" ? "https://channels.openzeppelin.com/testnet" : "")
).replace(/\/+$/, "");

const MAX_BODY_BYTES = 32_768;
/**
 * 1 XLM per transaction. A worker call measured ~0.24 XLM of resource fees on testnet
 * (2026-12-18), mostly rent for the 60-day TTL extensions plus the passkey check; the cap
 * leaves room for fee surges and still bounds what one request can spend.
 */
const MAX_RESOURCE_FEE_STROOPS = 10_000_000n;
const RATE_WINDOW_MS = 60_000;
const RATE_PER_IP = 12;
const RATE_GLOBAL = 120;

const WORKER_FUNCTIONS = new Set([
  "accept_employment",
  "decline_employment",
  "request_advance",
  "cancel_advance",
  "set_emergency_fund_ratio",
  "withdraw_emergency",
]);

/** smart-account-kit's shared deployer: sign-only, derived from the kit's public seed. */
const SHARED_DEPLOYER = Keypair.fromRawEd25519Seed(
  hash(Buffer.from("openzeppelin-smart-account-kit", "utf8")),
).publicKey();

class Rejection extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

function reply(status: number, body: Record<string, unknown>): Response {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

// --- Abuse limits (per server instance; testnet only needs a speed bump) ---

const windows = new Map<string, { start: number; count: number }>();

function allow(key: string, limit: number, now: number): boolean {
  const current = windows.get(key);
  if (!current || now - current.start >= RATE_WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  if (windows.size > 5_000) {
    for (const [key, value] of windows) {
      if (now - value.start >= RATE_WINDOW_MS) windows.delete(key);
    }
  }
  return !allow(`ip:${ip}`, RATE_PER_IP, now) || !allow("*", RATE_GLOBAL, now);
}

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

// --- What we sponsor ---

function signerOf(entry: xdr.SorobanAuthorizationEntry): string {
  const credentials = entry.credentials();
  switch (credentials.switch().name) {
    case "sorobanCredentialsAddress":
      return Address.fromScAddress(credentials.address().address()).toString();
    case "sorobanCredentialsAddressV2":
      return Address.fromScAddress(credentials.addressV2().address()).toString();
    default:
      throw new Rejection("Unsupported authorization.", 403);
  }
}

/** The authorization must cover exactly this call, with nothing nested under it. */
function requireExactRoot(
  entry: xdr.SorobanAuthorizationEntry,
  matches: (fn: xdr.SorobanAuthorizedFunction) => boolean,
): void {
  const root = entry.rootInvocation();
  if (root.subInvocations().length > 0 || !matches(root.function())) {
    throw new Rejection("The authorization does not match the call.", 403);
  }
}

async function requirePasskeyAccount(
  server: rpc.Server,
  address: string,
): Promise<void> {
  let instance: rpc.Api.LedgerEntryResult;
  try {
    instance = await server.getContractData(
      address,
      xdr.ScVal.scvLedgerKeyContractInstance(),
      rpc.Durability.Persistent,
    );
  } catch {
    throw new Rejection("That passkey account does not exist.", 403);
  }
  const executable = instance.val.contractData().val().instance().executable();
  const wasmHash =
    executable.switch().name === "contractExecutableWasm"
      ? executable.wasmHash().toString("hex")
      : "";
  if (wasmHash !== SMART_ACCOUNT_WASM_HASH) {
    throw new Rejection("Only DomesticPay passkey accounts are sponsored.", 403);
  }
}

async function checkWorkerCall(
  server: rpc.Server,
  call: xdr.InvokeContractArgs,
  entry: xdr.SorobanAuthorizationEntry,
): Promise<void> {
  if (Address.fromScAddress(call.contractAddress()).toString() !== CONTRACT_ID) {
    throw new Rejection("Only DomesticPay calls are sponsored.", 403);
  }
  if (!WORKER_FUNCTIONS.has(call.functionName().toString())) {
    throw new Rejection("This call is not sponsored.", 403);
  }
  const first = call.args()[0];
  const worker =
    first?.switch().name === "scvAddress"
      ? Address.fromScAddress(first.address()).toString()
      : "";
  if (!StrKey.isValidContract(worker) || signerOf(entry) !== worker) {
    throw new Rejection("The worker's passkey account must authorize the call.", 403);
  }
  requireExactRoot(
    entry,
    (fn) =>
      fn.switch().name === "sorobanAuthorizedFunctionTypeContractFn" &&
      fn.contractFn().toXDR("base64") === call.toXDR("base64"),
  );
  await requirePasskeyAccount(server, worker);
}

function isSinglePasskeySigner(value: xdr.ScVal | undefined): boolean {
  if (value?.switch().name !== "scvVec") return false;
  const signers = value.vec() ?? [];
  if (signers.length !== 1 || signers[0].switch().name !== "scvVec") return false;
  // Signer::External(verifier, key) is encoded as [Symbol("External"), Address, Bytes].
  const [variant, verifier, key] = signers[0].vec() ?? [];
  return (
    variant?.switch().name === "scvSymbol" &&
    variant.sym().toString() === "External" &&
    verifier?.switch().name === "scvAddress" &&
    Address.fromScAddress(verifier.address()).toString() ===
      WEBAUTHN_VERIFIER_ADDRESS &&
    key?.switch().name === "scvBytes"
  );
}

function checkDeployment(
  args: xdr.CreateContractArgsV2,
  entry: xdr.SorobanAuthorizationEntry,
): void {
  const executable = args.executable();
  if (
    executable.switch().name !== "contractExecutableWasm" ||
    executable.wasmHash().toString("hex") !== SMART_ACCOUNT_WASM_HASH
  ) {
    throw new Rejection("Only DomesticPay passkey accounts are sponsored.", 403);
  }
  const preimage = args.contractIdPreimage();
  if (
    preimage.switch().name !== "contractIdPreimageFromAddress" ||
    Address.fromScAddress(preimage.fromAddress().address()).toString() !==
      SHARED_DEPLOYER
  ) {
    throw new Rejection("Unexpected deployer.", 403);
  }
  const [signers, policies, ...extra] = args.constructorArgs();
  if (
    extra.length > 0 ||
    !isSinglePasskeySigner(signers) ||
    policies?.switch().name !== "scvMap" ||
    (policies.map() ?? []).length > 0
  ) {
    throw new Rejection("Unexpected account setup.", 403);
  }
  if (signerOf(entry) !== SHARED_DEPLOYER) {
    throw new Rejection("Unexpected authorization.", 403);
  }
  requireExactRoot(
    entry,
    (fn) =>
      fn.switch().name === "sorobanAuthorizedFunctionTypeCreateContractV2HostFn" &&
      fn.createContractV2HostFn().toXDR("base64") === args.toXDR("base64"),
  );
}

/** Runs the call with its signed authorization; a bad signature or contract error stops here. */
async function simulate(
  server: rpc.Server,
  func: xdr.HostFunction,
  auth: xdr.SorobanAuthorizationEntry[],
): Promise<void> {
  const tx = new TransactionBuilder(new Account(contract.NULL_ACCOUNT, "0"), {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.invokeHostFunction({ func, auth }))
    .setTimeout(60)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) {
    throw new Rejection(simulation.error);
  }
  if (rpc.Api.isSimulationRestore(simulation)) {
    throw new Rejection("Some contract data must be restored first.");
  }
  if (BigInt(simulation.minResourceFee) > MAX_RESOURCE_FEE_STROOPS) {
    console.warn(
      `[api/send] resource fee ${simulation.minResourceFee} above the ${MAX_RESOURCE_FEE_STROOPS} limit`,
    );
    throw new Rejection("This operation costs more than the sponsored limit.", 403);
  }
}

// --- OpenZeppelin Channels ---

const API_KEY_FIELDS = ["apiKey", "api_key", "key", "token"];
let mintedKey: Promise<string | null> | null = null;

function plausibleKey(value: unknown): value is string {
  return typeof value === "string" && value.trim().length >= 10 && value.trim().length <= 200;
}

/** Testnet keys are free and need no account: the same /gen endpoint the kit's reference proxy uses. */
async function mintTestnetKey(): Promise<string | null> {
  try {
    const response = await fetch(`${RELAYER_URL}/gen`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const text = await response.text();
    if (!response.ok) {
      console.warn(`[api/send] relayer key request answered ${response.status}`);
      return null;
    }
    try {
      const data = JSON.parse(text) as Record<string, unknown>;
      const key = API_KEY_FIELDS.map((field) => data[field]).find(plausibleKey);
      return key ? key.trim() : null;
    } catch {
      return plausibleKey(text) ? text.trim() : null;
    }
  } catch (error) {
    console.warn("[api/send] relayer key request failed", error);
    return null;
  }
}

function relayerApiKey(): Promise<string | null> {
  // A configured key wins; an empty or placeholder value counts as unset.
  const configured = process.env.RELAYER_API_KEY?.trim();
  if (plausibleKey(configured)) return Promise.resolve(configured);
  if (NETWORK !== "testnet" || !RELAYER_URL) return Promise.resolve(null);
  if (!mintedKey) {
    const pending = mintTestnetKey();
    pending.then((key) => {
      if (!key && mintedKey === pending) mintedKey = null;
    });
    mintedKey = pending;
  }
  return mintedKey;
}

type ChannelsReply = {
  success?: unknown;
  error?: unknown;
  data?: {
    transactionId?: string | null;
    hash?: string | null;
    status?: string | null;
    code?: unknown;
    details?: unknown;
  };
};

async function relay(func: string, auth: string[]) {
  const apiKey = await relayerApiKey();
  if (!RELAYER_URL || !apiKey) {
    throw new Rejection("Fee sponsoring is not configured on this server.", 503);
  }
  const response = await fetch(`${RELAYER_URL}/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ params: { func, auth } }),
    cache: "no-store",
    signal: AbortSignal.timeout(90_000),
  });
  const payload = (await response.json().catch(() => null)) as ChannelsReply | null;
  if (response.status === 401 || response.status === 403) {
    // A minted key that stopped working gets replaced on the next request.
    mintedKey = null;
  }
  if (!payload || typeof payload.success !== "boolean") {
    throw new Rejection(`The relayer answered with status ${response.status}.`, 502);
  }
  if (!payload.success) {
    throw new Rejection(
      typeof payload.error === "string" && payload.error
        ? payload.error
        : "The relayer rejected the transaction.",
      502,
      { code: payload.data?.code, details: payload.data?.details },
    );
  }
  return {
    transactionId: payload.data?.transactionId ?? null,
    hash: payload.data?.hash ?? null,
    status: payload.data?.status ?? null,
  };
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (!sameOrigin(request)) {
      throw new Rejection("Requests must come from this site.", 403);
    }
    if (rateLimited(clientIp(request))) {
      throw new Rejection("Too many requests. Please wait a minute.", 429);
    }
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) {
      throw new Rejection("Request too large.", 413);
    }
    let body: { func?: unknown; auth?: unknown };
    try {
      body = JSON.parse(text) as typeof body;
    } catch {
      throw new Rejection("Expected a JSON body.");
    }
    const { func, auth } = body;
    if (
      typeof func !== "string" ||
      !Array.isArray(auth) ||
      auth.length !== 1 ||
      typeof auth[0] !== "string"
    ) {
      throw new Rejection("Expected { func, auth } with one authorization entry.");
    }

    let hostFunction: xdr.HostFunction;
    let entry: xdr.SorobanAuthorizationEntry;
    try {
      hostFunction = xdr.HostFunction.fromXDR(func, "base64");
      entry = xdr.SorobanAuthorizationEntry.fromXDR(auth[0], "base64");
    } catch {
      throw new Rejection("Malformed transaction data.");
    }

    const server = new rpc.Server(RPC_URL);
    switch (hostFunction.switch().name) {
      case "hostFunctionTypeInvokeContract":
        await checkWorkerCall(server, hostFunction.invokeContract(), entry);
        break;
      case "hostFunctionTypeCreateContractV2":
        checkDeployment(hostFunction.createContractV2(), entry);
        break;
      default:
        throw new Rejection("This operation is not sponsored.", 403);
    }
    await simulate(server, hostFunction, [entry]);

    const data = await relay(func, [auth[0]]);
    return reply(200, { success: true, data });
  } catch (error) {
    if (error instanceof Rejection) {
      return reply(error.status, {
        success: false,
        error: error.message,
        ...(error.details ? { data: error.details } : {}),
      });
    }
    console.error("[api/send] relay failed", error);
    return reply(500, {
      success: false,
      error: "We could not send the operation. Please try again.",
    });
  }
}
