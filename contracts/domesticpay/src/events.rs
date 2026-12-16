//! Contract events (see docs/context/03-contract-spec.md). Publish with `.publish(&env)`.
#![allow(dead_code)] // consumed by lib.rs as the public functions are implemented

use soroban_sdk::{contractevent, Address};

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmploymentRegistered {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
    pub salary: i128,
    pub period_ledgers: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SalaryDeposited {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
    pub gross: i128,
    pub repaid: i128,
    pub emergency: i128,
    pub net: i128,
    pub on_time: bool,
    pub counted: bool,
    pub index: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdvanceRequested {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdvanceApproved {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct AdvanceRepaid {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmergencyWithdrawn {
    #[topic]
    pub worker: Address,
    pub amount: i128,
    pub remaining: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RatioUpdated {
    #[topic]
    pub worker: Address,
    pub ratio_bps: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmploymentAccepted {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EmploymentDeclined {
    #[topic]
    pub worker: Address,
    #[topic]
    pub employer: Address,
}
