#![no_std]

mod errors;
mod events;
mod storage;
mod types;

pub use errors::Error;
pub use types::*;

use crate::events::{EmploymentRegistered, RatioUpdated};
use soroban_sdk::{contract, contractimpl, Address, Env, Vec};

#[contract]
pub struct DomesticPay;

#[contractimpl]
impl DomesticPay {
    /// Stores admin, the fixed USDC token and the default config.
    pub fn __constructor(env: Env, admin: Address, token: Address) {
        storage::set_admin(&env, &admin);
        storage::set_token(&env, &token);
        storage::set_config(
            &env,
            &Config {
                min_ratio_bps: MIN_RATIO_BPS,
                max_ratio_bps: MAX_RATIO_BPS,
                default_ratio_bps: DEFAULT_RATIO_BPS,
                grace_bps: DEFAULT_GRACE_BPS,
            },
        );
    }

    pub fn token(env: Env) -> Address {
        storage::extend_instance(&env);
        storage::get_token(&env).unwrap()
    }

    pub fn get_config(env: Env) -> Config {
        storage::extend_instance(&env);
        storage::get_config(&env).unwrap()
    }

    /// Registers a new employment relationship or reactivates an inactive one preserving history.
    pub fn register_employment(
        env: Env,
        employer: Address,
        worker: Address,
        salary: i128,
        period_ledgers: u32,
    ) -> Result<(), Error> {
        storage::extend_instance(&env);
        employer.require_auth();

        if employer == worker {
            return Err(Error::SameAddress);
        }
        if salary <= 0 {
            return Err(Error::InvalidAmount);
        }
        if period_ledgers == 0 {
            return Err(Error::InvalidPeriod);
        }

        let employment = match storage::get_employment(&env, &employer, &worker) {
            Some(mut existing) => {
                if existing.active {
                    return Err(Error::EmploymentExists);
                }
                existing.salary = salary;
                existing.period_ledgers = period_ledgers;
                existing.active = true;
                existing
            }
            None => Employment {
                employer: employer.clone(),
                worker: worker.clone(),
                salary,
                period_ledgers,
                start_ledger: env.ledger().sequence(),
                last_deposit_ledger: 0,
                deposits: 0,
                on_time_deposits: 0,
                total_paid: 0,
                recent: Vec::new(&env),
                active: true,
            },
        };

        storage::set_employment(&env, &employer, &worker, &employment);

        let mut employers = storage::get_worker_employers(&env, &worker);
        if !employers.contains(&employer) {
            employers.push_back(employer.clone());
            storage::set_worker_employers(&env, &worker, &employers);
        }

        EmploymentRegistered {
            worker,
            employer,
            salary,
            period_ledgers,
        }
        .publish(&env);

        Ok(())
    }

    /// Marks an employment relationship as inactive unless an active advance has outstanding debt.
    pub fn end_employment(env: Env, employer: Address, worker: Address) -> Result<(), Error> {
        storage::extend_instance(&env);
        employer.require_auth();

        let mut employment =
            storage::get_employment(&env, &employer, &worker).ok_or(Error::EmploymentNotFound)?;

        if let Some(advance) = storage::get_advance(&env, &employer, &worker) {
            if advance.status == AdvanceStatus::Active && advance.outstanding > 0 {
                return Err(Error::AdvanceAlreadyOpen);
            }
        }

        employment.active = false;
        storage::set_employment(&env, &employer, &worker, &employment);

        Ok(())
    }

    /// Updates the worker's emergency fund savings ratio (in bps) within configured bounds.
    pub fn set_emergency_fund_ratio(
        env: Env,
        worker: Address,
        ratio_bps: u32,
    ) -> Result<(), Error> {
        storage::extend_instance(&env);
        worker.require_auth();

        let cfg = storage::get_config(&env).ok_or(Error::InvalidConfig)?;
        if ratio_bps < cfg.min_ratio_bps || ratio_bps > cfg.max_ratio_bps {
            return Err(Error::RatioOutOfBounds);
        }

        storage::set_ratio(&env, &worker, ratio_bps);
        RatioUpdated { worker, ratio_bps }.publish(&env);

        Ok(())
    }

    pub fn get_employment(env: Env, employer: Address, worker: Address) -> Option<Employment> {
        storage::extend_instance(&env);
        storage::get_employment(&env, &employer, &worker)
    }

    pub fn get_employers(env: Env, worker: Address) -> Vec<Address> {
        storage::extend_instance(&env);
        storage::get_worker_employers(&env, &worker)
    }

    pub fn get_ratio(env: Env, worker: Address) -> u32 {
        storage::extend_instance(&env);
        storage::get_ratio(&env, &worker).unwrap_or_else(|| {
            storage::get_config(&env)
                .map(|c| c.default_ratio_bps)
                .unwrap_or(DEFAULT_RATIO_BPS)
        })
    }
}

#[cfg(test)]
mod test;
