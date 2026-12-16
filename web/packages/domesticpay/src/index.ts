import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCMZNTLS4P44S2TWOMTEG6DL5OAYOHCFNU72LSW4S6BMNUWNGLJDRYVY",
  }
} as const


export interface Config {
  default_ratio_bps: u32;
  grace_bps: u32;
  max_ratio_bps: u32;
  min_period_ledgers: u32;
  min_ratio_bps: u32;
}


export interface Advance {
  amount: i128;
  approved_ledger: u32;
  employer: string;
  outstanding: i128;
  requested_ledger: u32;
  status: AdvanceStatus;
  worker: string;
}


export interface Employment {
  accepted: boolean;
  active: boolean;
  deposits: u32;
  employer: string;
  last_deposit_ledger: u32;
  on_time_deposits: u32;
  period_ledgers: u32;
  recent: Array<i128>;
  salary: i128;
  start_ledger: u32;
  total_paid: i128;
  worker: string;
}

export type AdvanceStatus = {tag: "Requested", values: void} | {tag: "Active", values: void} | {tag: "Repaid", values: void} | {tag: "Rejected", values: void} | {tag: "Cancelled", values: void};


export interface CreditProfile {
  active_employers: u32;
  advances_repaid: u32;
  advances_taken: u32;
  avg_income: i128;
  issued_at_ledger: u32;
  issued_at_timestamp: u64;
  on_time_deposits: u32;
  punctuality_bps: u32;
  repayment_bps: u32;
  savings_bps: u32;
  score: u32;
  tenure_bps: u32;
  tenure_ledgers: u32;
  tier: string;
  total_deposits: u32;
  total_income: i128;
  vault_balance: i128;
  version: u32;
  worker: string;
}


export interface PaymentRecord {
  counted: boolean;
  emergency: i128;
  employer: string;
  gross: i128;
  ledger: u32;
  net: i128;
  on_time: boolean;
  repaid: i128;
  timestamp: u64;
}

export const Errors = {
  1: {message:"InvalidAmount"},
  2: {message:"InvalidPeriod"},
  3: {message:"SameAddress"},
  4: {message:"EmploymentExists"},
  5: {message:"EmploymentNotFound"},
  6: {message:"EmploymentInactive"},
  7: {message:"RatioOutOfBounds"},
  8: {message:"AdvanceAlreadyOpen"},
  9: {message:"NoPendingAdvance"},
  10: {message:"ExceedsCreditLimit"},
  11: {message:"InsufficientHistory"},
  12: {message:"InsufficientVault"},
  13: {message:"InvalidConfig"},
  14: {message:"EmploymentNotAccepted"},
  15: {message:"TooManyPendingOffers"},
  16: {message:"NoPendingOffer"}
}










export interface Client {
  /**
   * Construct and simulate a token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  token: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a upgrade transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Upgrades the contract wasm executable (admin only).
   */
  upgrade: ({new_wasm_hash}: {new_wasm_hash: Buffer}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_ratio transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_ratio: ({worker}: {worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a get_config transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_config: (options?: MethodOptions) => Promise<AssembledTransaction<Config>>

  /**
   * Construct and simulate a set_config transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Updates the global config (admin only) after validating ratio and grace bounds.
   */
  set_config: ({config}: {config: Config}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_advance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_advance: ({employer, worker}: {employer: string, worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<Advance>>>

  /**
   * Construct and simulate a get_history transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_history: ({worker, start, limit}: {worker: string, start: u32, limit: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Array<PaymentRecord>>>

  /**
   * Construct and simulate a get_employers transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_employers: ({worker}: {worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<string>>>

  /**
   * Construct and simulate a cancel_advance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Cancels a pending (`Requested`) advance request by the worker.
   */
  cancel_advance: ({worker, employer}: {worker: string, employer: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a deposit_salary transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Deposits a salary payment, atomically deducting active advance repayment,
   * emergency fund savings, and transferring the net amount to the worker.
   */
  deposit_salary: ({employer, worker, amount}: {employer: string, worker: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<PaymentRecord>>>

  /**
   * Construct and simulate a end_employment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Marks an employment relationship as inactive unless an active advance has outstanding debt.
   */
  end_employment: ({employer, worker}: {employer: string, worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_employment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_employment: ({employer, worker}: {employer: string, worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<Employment>>>

  /**
   * Construct and simulate a reject_advance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Rejects a pending (`Requested`) advance request by the employer.
   */
  reject_advance: ({employer, worker}: {employer: string, worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a approve_advance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Approves a pending advance, revalidating the limit and transferring employer -> worker.
   */
  approve_advance: ({employer, worker}: {employer: string, worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Advance>>>

  /**
   * Construct and simulate a request_advance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Requests a salary advance up to the worker's credit limit with this employer.
   */
  request_advance: ({worker, employer, amount}: {worker: string, employer: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<Advance>>>

  /**
   * Construct and simulate a get_credit_limit transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Advance limit for one employment relationship (see 04-credit-model.md).
   */
  get_credit_limit: ({worker, employer}: {worker: string, employer: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a accept_employment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The worker accepts a pending employment offer; only then can it be paid and scored.
   */
  accept_employment: ({worker, employer}: {worker: string, employer: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_payment_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_payment_count: ({worker}: {worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a get_vault_balance transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_vault_balance: ({worker}: {worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a decline_employment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * The worker declines a pending employment offer.
   */
  decline_employment: ({worker, employer}: {worker: string, employer: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_credit_profile transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Portable credit passport aggregating every employment relationship of the worker.
   */
  get_credit_profile: ({worker}: {worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<CreditProfile>>

  /**
   * Construct and simulate a withdraw_emergency transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Withdraws part or all of the worker's emergency fund and returns the remaining balance.
   */
  withdraw_emergency: ({worker, amount}: {worker: string, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<Result<i128>>>

  /**
   * Construct and simulate a register_employment transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Registers a new employment relationship or reactivates an inactive one preserving history.
   */
  register_employment: ({employer, worker, salary, period_ledgers}: {employer: string, worker: string, salary: i128, period_ledgers: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

  /**
   * Construct and simulate a get_pending_employers transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Employers whose offers wait for the worker's answer.
   */
  get_pending_employers: ({worker}: {worker: string}, options?: MethodOptions) => Promise<AssembledTransaction<Array<string>>>

  /**
   * Construct and simulate a set_emergency_fund_ratio transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Updates the worker's emergency fund savings ratio (in bps) within configured bounds.
   */
  set_emergency_fund_ratio: ({worker, ratio_bps}: {worker: string, ratio_bps: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<void>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {admin, token}: {admin: string, token: string},
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy({admin, token}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAAAAAAAAFdG9rZW4AAAAAAAAAAAAAAQAAABM=",
        "AAAAAAAAADNVcGdyYWRlcyB0aGUgY29udHJhY3Qgd2FzbSBleGVjdXRhYmxlIChhZG1pbiBvbmx5KS4AAAAAB3VwZ3JhZGUAAAAAAQAAAAAAAAANbmV3X3dhc21faGFzaAAAAAAAA+4AAAAgAAAAAA==",
        "AAAAAAAAAAAAAAAJZ2V0X3JhdGlvAAAAAAAAAQAAAAAAAAAGd29ya2VyAAAAAAATAAAAAQAAAAQ=",
        "AAAAAAAAAAAAAAAKZ2V0X2NvbmZpZwAAAAAAAAAAAAEAAAfQAAAABkNvbmZpZwAA",
        "AAAAAAAAAE9VcGRhdGVzIHRoZSBnbG9iYWwgY29uZmlnIChhZG1pbiBvbmx5KSBhZnRlciB2YWxpZGF0aW5nIHJhdGlvIGFuZCBncmFjZSBib3VuZHMuAAAAAApzZXRfY29uZmlnAAAAAAABAAAAAAAAAAZjb25maWcAAAAAB9AAAAAGQ29uZmlnAAAAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAAAAAAAALZ2V0X2FkdmFuY2UAAAAAAgAAAAAAAAAIZW1wbG95ZXIAAAATAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAD6AAAB9AAAAAHQWR2YW5jZQA=",
        "AAAAAAAAAAAAAAALZ2V0X2hpc3RvcnkAAAAAAwAAAAAAAAAGd29ya2VyAAAAAAATAAAAAAAAAAVzdGFydAAAAAAAAAQAAAAAAAAABWxpbWl0AAAAAAAABAAAAAEAAAPqAAAH0AAAAA1QYXltZW50UmVjb3JkAAAA",
        "AAAAAAAAADpTdG9yZXMgYWRtaW4sIHRoZSBmaXhlZCBVU0RDIHRva2VuIGFuZCB0aGUgZGVmYXVsdCBjb25maWcuAAAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAFdG9rZW4AAAAAAAATAAAAAA==",
        "AAAAAAAAAAAAAAANZ2V0X2VtcGxveWVycwAAAAAAAAEAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAPqAAAAEw==",
        "AAAAAAAAAD5DYW5jZWxzIGEgcGVuZGluZyAoYFJlcXVlc3RlZGApIGFkdmFuY2UgcmVxdWVzdCBieSB0aGUgd29ya2VyLgAAAAAADmNhbmNlbF9hZHZhbmNlAAAAAAACAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAAAAAAACGVtcGxveWVyAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAJBEZXBvc2l0cyBhIHNhbGFyeSBwYXltZW50LCBhdG9taWNhbGx5IGRlZHVjdGluZyBhY3RpdmUgYWR2YW5jZSByZXBheW1lbnQsCmVtZXJnZW5jeSBmdW5kIHNhdmluZ3MsIGFuZCB0cmFuc2ZlcnJpbmcgdGhlIG5ldCBhbW91bnQgdG8gdGhlIHdvcmtlci4AAAAOZGVwb3NpdF9zYWxhcnkAAAAAAAMAAAAAAAAACGVtcGxveWVyAAAAEwAAAAAAAAAGd29ya2VyAAAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAABAAAD6QAAB9AAAAANUGF5bWVudFJlY29yZAAAAAAAAAM=",
        "AAAAAAAAAFtNYXJrcyBhbiBlbXBsb3ltZW50IHJlbGF0aW9uc2hpcCBhcyBpbmFjdGl2ZSB1bmxlc3MgYW4gYWN0aXZlIGFkdmFuY2UgaGFzIG91dHN0YW5kaW5nIGRlYnQuAAAAAA5lbmRfZW1wbG95bWVudAAAAAAAAgAAAAAAAAAIZW1wbG95ZXIAAAATAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAD6QAAAAIAAAAD",
        "AAAAAAAAAAAAAAAOZ2V0X2VtcGxveW1lbnQAAAAAAAIAAAAAAAAACGVtcGxveWVyAAAAEwAAAAAAAAAGd29ya2VyAAAAAAATAAAAAQAAA+gAAAfQAAAACkVtcGxveW1lbnQAAA==",
        "AAAAAAAAAEBSZWplY3RzIGEgcGVuZGluZyAoYFJlcXVlc3RlZGApIGFkdmFuY2UgcmVxdWVzdCBieSB0aGUgZW1wbG95ZXIuAAAADnJlamVjdF9hZHZhbmNlAAAAAAACAAAAAAAAAAhlbXBsb3llcgAAABMAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAFdBcHByb3ZlcyBhIHBlbmRpbmcgYWR2YW5jZSwgcmV2YWxpZGF0aW5nIHRoZSBsaW1pdCBhbmQgdHJhbnNmZXJyaW5nIGVtcGxveWVyIC0+IHdvcmtlci4AAAAAD2FwcHJvdmVfYWR2YW5jZQAAAAACAAAAAAAAAAhlbXBsb3llcgAAABMAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAPpAAAH0AAAAAdBZHZhbmNlAAAAAAM=",
        "AAAAAAAAAE1SZXF1ZXN0cyBhIHNhbGFyeSBhZHZhbmNlIHVwIHRvIHRoZSB3b3JrZXIncyBjcmVkaXQgbGltaXQgd2l0aCB0aGlzIGVtcGxveWVyLgAAAAAAAA9yZXF1ZXN0X2FkdmFuY2UAAAAAAwAAAAAAAAAGd29ya2VyAAAAAAATAAAAAAAAAAhlbXBsb3llcgAAABMAAAAAAAAABmFtb3VudAAAAAAACwAAAAEAAAPpAAAH0AAAAAdBZHZhbmNlAAAAAAM=",
        "AAAAAAAAAEdBZHZhbmNlIGxpbWl0IGZvciBvbmUgZW1wbG95bWVudCByZWxhdGlvbnNoaXAgKHNlZSAwNC1jcmVkaXQtbW9kZWwubWQpLgAAAAAQZ2V0X2NyZWRpdF9saW1pdAAAAAIAAAAAAAAABndvcmtlcgAAAAAAEwAAAAAAAAAIZW1wbG95ZXIAAAATAAAAAQAAAAs=",
        "AAAAAAAAAFNUaGUgd29ya2VyIGFjY2VwdHMgYSBwZW5kaW5nIGVtcGxveW1lbnQgb2ZmZXI7IG9ubHkgdGhlbiBjYW4gaXQgYmUgcGFpZCBhbmQgc2NvcmVkLgAAAAARYWNjZXB0X2VtcGxveW1lbnQAAAAAAAACAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAAAAAAACGVtcGxveWVyAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAAAAAAARZ2V0X3BheW1lbnRfY291bnQAAAAAAAABAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAABA==",
        "AAAAAAAAAAAAAAARZ2V0X3ZhdWx0X2JhbGFuY2UAAAAAAAABAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAACw==",
        "AAAAAAAAAC9UaGUgd29ya2VyIGRlY2xpbmVzIGEgcGVuZGluZyBlbXBsb3ltZW50IG9mZmVyLgAAAAASZGVjbGluZV9lbXBsb3ltZW50AAAAAAACAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAAAAAAACGVtcGxveWVyAAAAEwAAAAEAAAPpAAAAAgAAAAM=",
        "AAAAAAAAAFFQb3J0YWJsZSBjcmVkaXQgcGFzc3BvcnQgYWdncmVnYXRpbmcgZXZlcnkgZW1wbG95bWVudCByZWxhdGlvbnNoaXAgb2YgdGhlIHdvcmtlci4AAAAAAAASZ2V0X2NyZWRpdF9wcm9maWxlAAAAAAABAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAH0AAAAA1DcmVkaXRQcm9maWxlAAAA",
        "AAAAAAAAAFdXaXRoZHJhd3MgcGFydCBvciBhbGwgb2YgdGhlIHdvcmtlcidzIGVtZXJnZW5jeSBmdW5kIGFuZCByZXR1cm5zIHRoZSByZW1haW5pbmcgYmFsYW5jZS4AAAAAEndpdGhkcmF3X2VtZXJnZW5jeQAAAAAAAgAAAAAAAAAGd29ya2VyAAAAAAATAAAAAAAAAAZhbW91bnQAAAAAAAsAAAABAAAD6QAAAAsAAAAD",
        "AAAAAAAAAFpSZWdpc3RlcnMgYSBuZXcgZW1wbG95bWVudCByZWxhdGlvbnNoaXAgb3IgcmVhY3RpdmF0ZXMgYW4gaW5hY3RpdmUgb25lIHByZXNlcnZpbmcgaGlzdG9yeS4AAAAAABNyZWdpc3Rlcl9lbXBsb3ltZW50AAAAAAQAAAAAAAAACGVtcGxveWVyAAAAEwAAAAAAAAAGd29ya2VyAAAAAAATAAAAAAAAAAZzYWxhcnkAAAAAAAsAAAAAAAAADnBlcmlvZF9sZWRnZXJzAAAAAAAEAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAAAAADRFbXBsb3llcnMgd2hvc2Ugb2ZmZXJzIHdhaXQgZm9yIHRoZSB3b3JrZXIncyBhbnN3ZXIuAAAAFWdldF9wZW5kaW5nX2VtcGxveWVycwAAAAAAAAEAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAPqAAAAEw==",
        "AAAAAAAAAFRVcGRhdGVzIHRoZSB3b3JrZXIncyBlbWVyZ2VuY3kgZnVuZCBzYXZpbmdzIHJhdGlvIChpbiBicHMpIHdpdGhpbiBjb25maWd1cmVkIGJvdW5kcy4AAAAYc2V0X2VtZXJnZW5jeV9mdW5kX3JhdGlvAAAAAgAAAAAAAAAGd29ya2VyAAAAAAATAAAAAAAAAAlyYXRpb19icHMAAAAAAAAEAAAAAQAAA+kAAAACAAAAAw==",
        "AAAAAQAAAAAAAAAAAAAABkNvbmZpZwAAAAAABQAAAAAAAAARZGVmYXVsdF9yYXRpb19icHMAAAAAAAAEAAAAAAAAAAlncmFjZV9icHMAAAAAAAAEAAAAAAAAAA1tYXhfcmF0aW9fYnBzAAAAAAAABAAAAAAAAAASbWluX3BlcmlvZF9sZWRnZXJzAAAAAAAEAAAAAAAAAA1taW5fcmF0aW9fYnBzAAAAAAAABA==",
        "AAAAAQAAAAAAAAAAAAAAB0FkdmFuY2UAAAAABwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAA9hcHByb3ZlZF9sZWRnZXIAAAAABAAAAAAAAAAIZW1wbG95ZXIAAAATAAAAAAAAAAtvdXRzdGFuZGluZwAAAAALAAAAAAAAABByZXF1ZXN0ZWRfbGVkZ2VyAAAABAAAAAAAAAAGc3RhdHVzAAAAAAfQAAAADUFkdmFuY2VTdGF0dXMAAAAAAAAAAAAABndvcmtlcgAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAACkVtcGxveW1lbnQAAAAAAAwAAAAAAAAACGFjY2VwdGVkAAAAAQAAAAAAAAAGYWN0aXZlAAAAAAABAAAAAAAAAAhkZXBvc2l0cwAAAAQAAAAAAAAACGVtcGxveWVyAAAAEwAAAAAAAAATbGFzdF9kZXBvc2l0X2xlZGdlcgAAAAAEAAAAAAAAABBvbl90aW1lX2RlcG9zaXRzAAAABAAAAAAAAAAOcGVyaW9kX2xlZGdlcnMAAAAAAAQAAAAAAAAABnJlY2VudAAAAAAD6gAAAAsAAAAAAAAABnNhbGFyeQAAAAAACwAAAAAAAAAMc3RhcnRfbGVkZ2VyAAAABAAAAAAAAAAKdG90YWxfcGFpZAAAAAAACwAAAAAAAAAGd29ya2VyAAAAAAAT",
        "AAAAAgAAAAAAAAAAAAAADUFkdmFuY2VTdGF0dXMAAAAAAAAFAAAAAAAAAAAAAAAJUmVxdWVzdGVkAAAAAAAAAAAAAAAAAAAGQWN0aXZlAAAAAAAAAAAAAAAAAAZSZXBhaWQAAAAAAAAAAAAAAAAACFJlamVjdGVkAAAAAAAAAAAAAAAJQ2FuY2VsbGVkAAAA",
        "AAAAAQAAAAAAAAAAAAAADUNyZWRpdFByb2ZpbGUAAAAAAAATAAAAAAAAABBhY3RpdmVfZW1wbG95ZXJzAAAABAAAAAAAAAAPYWR2YW5jZXNfcmVwYWlkAAAAAAQAAAAAAAAADmFkdmFuY2VzX3Rha2VuAAAAAAAEAAAAAAAAAAphdmdfaW5jb21lAAAAAAALAAAAAAAAABBpc3N1ZWRfYXRfbGVkZ2VyAAAABAAAAAAAAAATaXNzdWVkX2F0X3RpbWVzdGFtcAAAAAAGAAAAAAAAABBvbl90aW1lX2RlcG9zaXRzAAAABAAAAAAAAAAPcHVuY3R1YWxpdHlfYnBzAAAAAAQAAAAAAAAADXJlcGF5bWVudF9icHMAAAAAAAAEAAAAAAAAAAtzYXZpbmdzX2JwcwAAAAAEAAAAAAAAAAVzY29yZQAAAAAAAAQAAAAAAAAACnRlbnVyZV9icHMAAAAAAAQAAAAAAAAADnRlbnVyZV9sZWRnZXJzAAAAAAAEAAAAAAAAAAR0aWVyAAAAEQAAAAAAAAAOdG90YWxfZGVwb3NpdHMAAAAAAAQAAAAAAAAADHRvdGFsX2luY29tZQAAAAsAAAAAAAAADXZhdWx0X2JhbGFuY2UAAAAAAAALAAAAAAAAAAd2ZXJzaW9uAAAAAAQAAAAAAAAABndvcmtlcgAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAADVBheW1lbnRSZWNvcmQAAAAAAAAJAAAAAAAAAAdjb3VudGVkAAAAAAEAAAAAAAAACWVtZXJnZW5jeQAAAAAAAAsAAAAAAAAACGVtcGxveWVyAAAAEwAAAAAAAAAFZ3Jvc3MAAAAAAAALAAAAAAAAAAZsZWRnZXIAAAAAAAQAAAAAAAAAA25ldAAAAAALAAAAAAAAAAdvbl90aW1lAAAAAAEAAAAAAAAABnJlcGFpZAAAAAAACwAAAAAAAAAJdGltZXN0YW1wAAAAAAAABg==",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAEAAAAAAAAAANSW52YWxpZEFtb3VudAAAAAAAAAEAAAAAAAAADUludmFsaWRQZXJpb2QAAAAAAAACAAAAAAAAAAtTYW1lQWRkcmVzcwAAAAADAAAAAAAAABBFbXBsb3ltZW50RXhpc3RzAAAABAAAAAAAAAASRW1wbG95bWVudE5vdEZvdW5kAAAAAAAFAAAAAAAAABJFbXBsb3ltZW50SW5hY3RpdmUAAAAAAAYAAAAAAAAAEFJhdGlvT3V0T2ZCb3VuZHMAAAAHAAAAAAAAABJBZHZhbmNlQWxyZWFkeU9wZW4AAAAAAAgAAAAAAAAAEE5vUGVuZGluZ0FkdmFuY2UAAAAJAAAAAAAAABJFeGNlZWRzQ3JlZGl0TGltaXQAAAAAAAoAAAAAAAAAE0luc3VmZmljaWVudEhpc3RvcnkAAAAACwAAAAAAAAARSW5zdWZmaWNpZW50VmF1bHQAAAAAAAAMAAAAAAAAAA1JbnZhbGlkQ29uZmlnAAAAAAAADQAAAAAAAAAVRW1wbG95bWVudE5vdEFjY2VwdGVkAAAAAAAADgAAAAAAAAAUVG9vTWFueVBlbmRpbmdPZmZlcnMAAAAPAAAAAAAAAA5Ob1BlbmRpbmdPZmZlcgAAAAAAEA==",
        "AAAABQAAAAAAAAAAAAAADFJhdGlvVXBkYXRlZAAAAAEAAAANcmF0aW9fdXBkYXRlZAAAAAAAAAIAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAAAAAAACXJhdGlvX2JwcwAAAAAAAAQAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADUFkdmFuY2VSZXBhaWQAAAAAAAABAAAADmFkdmFuY2VfcmVwYWlkAAAAAAADAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAAAAAAAAhlbXBsb3llcgAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAD0FkdmFuY2VBcHByb3ZlZAAAAAABAAAAEGFkdmFuY2VfYXBwcm92ZWQAAAADAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAAAAAAAAhlbXBsb3llcgAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAD1NhbGFyeURlcG9zaXRlZAAAAAABAAAAEHNhbGFyeV9kZXBvc2l0ZWQAAAAJAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAAAAAAAAhlbXBsb3llcgAAABMAAAABAAAAAAAAAAVncm9zcwAAAAAAAAsAAAAAAAAAAAAAAAZyZXBhaWQAAAAAAAsAAAAAAAAAAAAAAAllbWVyZ2VuY3kAAAAAAAALAAAAAAAAAAAAAAADbmV0AAAAAAsAAAAAAAAAAAAAAAdvbl90aW1lAAAAAAEAAAAAAAAAAAAAAAdjb3VudGVkAAAAAAEAAAAAAAAAAAAAAAVpbmRleAAAAAAAAAQAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEEFkdmFuY2VSZXF1ZXN0ZWQAAAABAAAAEWFkdmFuY2VfcmVxdWVzdGVkAAAAAAAAAwAAAAAAAAAGd29ya2VyAAAAAAATAAAAAQAAAAAAAAAIZW1wbG95ZXIAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAEkVtZXJnZW5jeVdpdGhkcmF3bgAAAAAAAQAAABNlbWVyZ2VuY3lfd2l0aGRyYXduAAAAAAMAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAACXJlbWFpbmluZwAAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAEkVtcGxveW1lbnRBY2NlcHRlZAAAAAAAAQAAABNlbXBsb3ltZW50X2FjY2VwdGVkAAAAAAIAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAAAAAAACGVtcGxveWVyAAAAEwAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAAEkVtcGxveW1lbnREZWNsaW5lZAAAAAAAAQAAABNlbXBsb3ltZW50X2RlY2xpbmVkAAAAAAIAAAAAAAAABndvcmtlcgAAAAAAEwAAAAEAAAAAAAAACGVtcGxveWVyAAAAEwAAAAEAAAAC",
        "AAAABQAAAAAAAAAAAAAAFEVtcGxveW1lbnRSZWdpc3RlcmVkAAAAAQAAABVlbXBsb3ltZW50X3JlZ2lzdGVyZWQAAAAAAAAEAAAAAAAAAAZ3b3JrZXIAAAAAABMAAAABAAAAAAAAAAhlbXBsb3llcgAAABMAAAABAAAAAAAAAAZzYWxhcnkAAAAAAAsAAAAAAAAAAAAAAA5wZXJpb2RfbGVkZ2VycwAAAAAABAAAAAAAAAAC" ]),
      options
    )
  }
  public readonly fromJSON = {
    token: this.txFromJSON<string>,
        upgrade: this.txFromJSON<null>,
        get_ratio: this.txFromJSON<u32>,
        get_config: this.txFromJSON<Config>,
        set_config: this.txFromJSON<Result<void>>,
        get_advance: this.txFromJSON<Option<Advance>>,
        get_history: this.txFromJSON<Array<PaymentRecord>>,
        get_employers: this.txFromJSON<Array<string>>,
        cancel_advance: this.txFromJSON<Result<void>>,
        deposit_salary: this.txFromJSON<Result<PaymentRecord>>,
        end_employment: this.txFromJSON<Result<void>>,
        get_employment: this.txFromJSON<Option<Employment>>,
        reject_advance: this.txFromJSON<Result<void>>,
        approve_advance: this.txFromJSON<Result<Advance>>,
        request_advance: this.txFromJSON<Result<Advance>>,
        get_credit_limit: this.txFromJSON<i128>,
        accept_employment: this.txFromJSON<Result<void>>,
        get_payment_count: this.txFromJSON<u32>,
        get_vault_balance: this.txFromJSON<i128>,
        decline_employment: this.txFromJSON<Result<void>>,
        get_credit_profile: this.txFromJSON<CreditProfile>,
        withdraw_emergency: this.txFromJSON<Result<i128>>,
        register_employment: this.txFromJSON<Result<void>>,
        get_pending_employers: this.txFromJSON<Array<string>>,
        set_emergency_fund_ratio: this.txFromJSON<Result<void>>
  }
}