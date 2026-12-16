//! Constants and contract types (see docs/context/03-contract-spec.md).
use soroban_sdk::{contracttype, Address, Symbol, Vec};

pub const BPS_DENOM: i128 = 10_000;
pub const DEFAULT_RATIO_BPS: u32 = 1_000; // 10% to the emergency fund by default
pub const MIN_RATIO_BPS: u32 = 500; // forced-savings floor: 5%
pub const MAX_RATIO_BPS: u32 = 3_000; // ceiling: 30%
pub const DEFAULT_GRACE_BPS: u32 = 2_000; // punctuality grace: 20% of the period
pub const RECENT_WINDOW: u32 = 3; // recent payments to average
pub const SCORE_FULL_TENURE_PAYMENTS: u32 = 12;
pub const MAX_HISTORY_PAGE: u32 = 50;

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Admin,                        // instance: Address
    Token,                        // instance: Address (USDC SAC)
    Config,                       // instance: Config
    Employment(Address, Address), // persistent: (employer, worker) -> Employment
    WorkerEmployers(Address),     // persistent: worker -> Vec<Address>
    Stats(Address),               // persistent: worker -> WorkerStats
    Vault(Address),               // persistent: worker -> i128 (emergency fund balance)
    Ratio(Address),               // persistent: worker -> u32 (bps)
    Advance(Address, Address),    // persistent: (employer, worker) -> Advance
    PayCount(Address),            // persistent: worker -> u32
    Pay(Address, u32),            // persistent: (worker, index) -> PaymentRecord
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub min_ratio_bps: u32,
    pub max_ratio_bps: u32,
    pub default_ratio_bps: u32,
    pub grace_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Employment {
    pub employer: Address,
    pub worker: Address,
    pub salary: i128,        // agreed salary per period (reference)
    pub period_ledgers: u32, // pay period length in ledgers
    pub start_ledger: u32,
    pub last_deposit_ledger: u32, // 0 if never paid
    pub deposits: u32,
    pub on_time_deposits: u32,
    pub total_paid: i128,  // sum of gross
    pub recent: Vec<i128>, // last RECENT_WINDOW gross amounts (FIFO)
    pub active: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct WorkerStats {
    pub first_ledger: u32, // ledger of the first payment received (0 = never)
    pub total_deposits: u32,
    pub on_time_deposits: u32,
    pub total_gross: i128,
    pub advances_taken: u32,  // approved advances
    pub advances_repaid: u32, // fully repaid advances
    pub total_advanced: i128,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum AdvanceStatus {
    Requested,
    Active,
    Repaid,
    Rejected,
    Cancelled,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Advance {
    pub employer: Address,
    pub worker: Address,
    pub amount: i128,
    pub outstanding: i128,
    pub status: AdvanceStatus,
    pub requested_ledger: u32,
    pub approved_ledger: u32, // 0 if not approved
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaymentRecord {
    pub employer: Address,
    pub gross: i128,
    pub repaid: i128,
    pub emergency: i128,
    pub net: i128,
    pub ledger: u32,
    pub timestamp: u64,
    pub on_time: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CreditProfile {
    pub worker: Address,
    pub score: u32,          // 0..=1000
    pub tier: Symbol,        // "A" | "B" | "C" | "D" | "NEW"
    pub tenure_ledgers: u32, // current ledger - first_ledger
    pub total_deposits: u32,
    pub on_time_deposits: u32,
    pub punctuality_bps: u32,
    pub total_income: i128,
    pub avg_income: i128, // total_gross / total_deposits
    pub advances_taken: u32,
    pub advances_repaid: u32,
    pub repayment_bps: u32,
    pub tenure_bps: u32,  // score component: payments counted toward full tenure
    pub savings_bps: u32, // score component: emergency vault vs average income
    pub vault_balance: i128,
    pub active_employers: u32,
    pub issued_at_ledger: u32,
    pub issued_at_timestamp: u64,
    pub version: u32, // score model version (starts at 1)
}
