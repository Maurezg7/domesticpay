//! Typed storage helpers. Instance: Admin/Token/Config. Persistent: everything else.
//! Every persistent write extends the entry TTL; public functions call `extend_instance`.
#![allow(dead_code)] // consumed by lib.rs as the public functions are implemented

use soroban_sdk::{Address, Env, IntoVal, TryFromVal, Val, Vec};

use crate::types::{Advance, Config, DataKey, Employment, PaymentRecord, WorkerStats};

pub const DAY_IN_LEDGERS: u32 = 17_280;
pub const TTL_THRESHOLD: u32 = 30 * DAY_IN_LEDGERS;
pub const TTL_EXTEND_TO: u32 = 60 * DAY_IN_LEDGERS;

/// Extends the instance TTL (Admin, Token, Config). Call from every public function.
pub fn extend_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD, TTL_EXTEND_TO);
}

fn persistent_get<T: TryFromVal<Env, Val>>(env: &Env, key: &DataKey) -> Option<T> {
    env.storage().persistent().get(key)
}

fn persistent_set<T: IntoVal<Env, Val>>(env: &Env, key: &DataKey, value: &T) {
    let storage = env.storage().persistent();
    storage.set(key, value);
    storage.extend_ttl(key, TTL_THRESHOLD, TTL_EXTEND_TO);
}

// ---- Instance ----

pub fn has_admin(env: &Env) -> bool {
    env.storage().instance().has(&DataKey::Admin)
}

pub fn get_admin(env: &Env) -> Option<Address> {
    env.storage().instance().get(&DataKey::Admin)
}

pub fn set_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&DataKey::Admin, admin);
}

pub fn get_token(env: &Env) -> Option<Address> {
    env.storage().instance().get(&DataKey::Token)
}

pub fn set_token(env: &Env, token: &Address) {
    env.storage().instance().set(&DataKey::Token, token);
}

pub fn get_config(env: &Env) -> Option<Config> {
    env.storage().instance().get(&DataKey::Config)
}

pub fn set_config(env: &Env, config: &Config) {
    env.storage().instance().set(&DataKey::Config, config);
}

// ---- Persistent ----

pub fn get_employment(env: &Env, employer: &Address, worker: &Address) -> Option<Employment> {
    persistent_get(env, &DataKey::Employment(employer.clone(), worker.clone()))
}

pub fn set_employment(env: &Env, employer: &Address, worker: &Address, v: &Employment) {
    let key = DataKey::Employment(employer.clone(), worker.clone());
    persistent_set(env, &key, v);
}

pub fn get_worker_employers(env: &Env, worker: &Address) -> Vec<Address> {
    persistent_get(env, &DataKey::WorkerEmployers(worker.clone())).unwrap_or_else(|| Vec::new(env))
}

pub fn set_worker_employers(env: &Env, worker: &Address, v: &Vec<Address>) {
    persistent_set(env, &DataKey::WorkerEmployers(worker.clone()), v);
}

pub fn get_pending_employers(env: &Env, worker: &Address) -> Vec<Address> {
    persistent_get(env, &DataKey::PendingEmployers(worker.clone())).unwrap_or_else(|| Vec::new(env))
}

pub fn set_pending_employers(env: &Env, worker: &Address, v: &Vec<Address>) {
    persistent_set(env, &DataKey::PendingEmployers(worker.clone()), v);
}

/// Removes `employer` from the worker's pending offers (no-op when absent).
pub fn remove_pending_employer(env: &Env, worker: &Address, employer: &Address) {
    let mut pending = get_pending_employers(env, worker);
    if let Some(index) = pending.first_index_of(employer) {
        pending.remove(index);
        set_pending_employers(env, worker, &pending);
    }
}

pub fn get_stats(env: &Env, worker: &Address) -> Option<WorkerStats> {
    persistent_get(env, &DataKey::Stats(worker.clone()))
}

pub fn set_stats(env: &Env, worker: &Address, v: &WorkerStats) {
    persistent_set(env, &DataKey::Stats(worker.clone()), v);
}

pub fn get_vault(env: &Env, worker: &Address) -> i128 {
    persistent_get(env, &DataKey::Vault(worker.clone())).unwrap_or(0)
}

pub fn set_vault(env: &Env, worker: &Address, amount: i128) {
    persistent_set(env, &DataKey::Vault(worker.clone()), &amount);
}

pub fn get_ratio(env: &Env, worker: &Address) -> Option<u32> {
    persistent_get(env, &DataKey::Ratio(worker.clone()))
}

pub fn set_ratio(env: &Env, worker: &Address, ratio_bps: u32) {
    persistent_set(env, &DataKey::Ratio(worker.clone()), &ratio_bps);
}

pub fn get_advance(env: &Env, employer: &Address, worker: &Address) -> Option<Advance> {
    persistent_get(env, &DataKey::Advance(employer.clone(), worker.clone()))
}

pub fn set_advance(env: &Env, employer: &Address, worker: &Address, v: &Advance) {
    let key = DataKey::Advance(employer.clone(), worker.clone());
    persistent_set(env, &key, v);
}

pub fn get_pay_count(env: &Env, worker: &Address) -> u32 {
    persistent_get(env, &DataKey::PayCount(worker.clone())).unwrap_or(0)
}

pub fn set_pay_count(env: &Env, worker: &Address, count: u32) {
    persistent_set(env, &DataKey::PayCount(worker.clone()), &count);
}

pub fn get_payment(env: &Env, worker: &Address, index: u32) -> Option<PaymentRecord> {
    persistent_get(env, &DataKey::Pay(worker.clone(), index))
}

pub fn set_payment(env: &Env, worker: &Address, index: u32, v: &PaymentRecord) {
    persistent_set(env, &DataKey::Pay(worker.clone(), index), v);
}
