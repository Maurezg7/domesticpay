#![no_std]

mod credit;
mod errors;
mod events;
mod storage;
mod types;

pub use errors::Error;
pub use types::*;

use crate::events::{
    AdvanceApproved, AdvanceRepaid, AdvanceRequested, EmergencyWithdrawn, EmploymentAccepted,
    EmploymentDeclined, EmploymentRegistered, RatioUpdated, SalaryDeposited,
};
use soroban_sdk::{
    contract, contractimpl, token, Address, BytesN, ContractExecutable, Env, Symbol, Vec,
};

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
                min_period_ledgers: MIN_PERIOD_LEDGERS,
            },
        );
        storage::extend_instance(&env);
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
        let cfg = storage::get_config(&env).ok_or(Error::InvalidConfig)?;
        if period_ledgers == 0 || period_ledgers < cfg.min_period_ledgers {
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
                // New terms: the worker has to accept them again.
                existing.accepted = false;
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
                accepted: false,
            },
        };

        // The offer waits for the worker: a stranger cannot attach history to her passport.
        let mut pending = storage::get_pending_employers(&env, &worker);
        if !pending.contains(&employer) {
            if pending.len() >= MAX_PENDING_OFFERS {
                return Err(Error::TooManyPendingOffers);
            }
            pending.push_back(employer.clone());
            storage::set_pending_employers(&env, &worker, &pending);
        }

        storage::set_employment(&env, &employer, &worker, &employment);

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

        if !employment.accepted {
            storage::remove_pending_employer(&env, &worker, &employer);
        }
        employment.active = false;
        storage::set_employment(&env, &employer, &worker, &employment);

        Ok(())
    }

    /// The worker accepts a pending employment offer; only then can it be paid and scored.
    pub fn accept_employment(env: Env, worker: Address, employer: Address) -> Result<(), Error> {
        storage::extend_instance(&env);
        worker.require_auth();

        let mut employment = pending_offer(&env, &employer, &worker)?;
        employment.accepted = true;
        storage::set_employment(&env, &employer, &worker, &employment);
        storage::remove_pending_employer(&env, &worker, &employer);

        let mut employers = storage::get_worker_employers(&env, &worker);
        if !employers.contains(&employer) {
            employers.push_back(employer.clone());
            storage::set_worker_employers(&env, &worker, &employers);
        }

        EmploymentAccepted { worker, employer }.publish(&env);
        Ok(())
    }

    /// The worker declines a pending employment offer.
    pub fn decline_employment(env: Env, worker: Address, employer: Address) -> Result<(), Error> {
        storage::extend_instance(&env);
        worker.require_auth();

        let mut employment = pending_offer(&env, &employer, &worker)?;
        employment.active = false;
        storage::set_employment(&env, &employer, &worker, &employment);
        storage::remove_pending_employer(&env, &worker, &employer);

        EmploymentDeclined { worker, employer }.publish(&env);
        Ok(())
    }

    /// Employers whose offers wait for the worker's answer.
    pub fn get_pending_employers(env: Env, worker: Address) -> Vec<Address> {
        storage::extend_instance(&env);
        storage::get_pending_employers(&env, &worker)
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

    /// Deposits a salary payment, atomically deducting active advance repayment,
    /// emergency fund savings, and transferring the net amount to the worker.
    pub fn deposit_salary(
        env: Env,
        employer: Address,
        worker: Address,
        amount: i128,
    ) -> Result<PaymentRecord, Error> {
        storage::extend_instance(&env);
        employer.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut emp =
            storage::get_employment(&env, &employer, &worker).ok_or(Error::EmploymentNotFound)?;
        if !emp.active {
            return Err(Error::EmploymentInactive);
        }
        if !emp.accepted {
            return Err(Error::EmploymentNotAccepted);
        }

        let now = env.ledger().sequence();
        let timestamp = env.ledger().timestamp();

        let cfg = storage::get_config(&env).ok_or(Error::InvalidConfig)?;
        let grace = (emp.period_ledgers as u64) * (cfg.grace_bps as u64) / (BPS_DENOM as u64);
        let next_due = (emp.last_deposit_ledger as u64) + (emp.period_ledgers as u64);
        let first = emp.last_deposit_ledger == 0;
        let on_time = first || (now as u64) <= next_due + grace;
        // At most one scored payment per period: extra payments still move money but
        // do not add history, so the score cannot be inflated by paying many times.
        let counted = first || (now as u64) + grace >= next_due;

        let mut stats = storage::get_stats(&env, &worker).unwrap_or_else(empty_stats);

        let repaid = if let Some(mut adv) = storage::get_advance(&env, &employer, &worker) {
            if adv.status == AdvanceStatus::Active {
                let r = adv.outstanding.min(amount);
                adv.outstanding -= r;
                if adv.outstanding == 0 {
                    adv.status = AdvanceStatus::Repaid;
                    stats.advances_repaid += 1;
                    AdvanceRepaid {
                        worker: worker.clone(),
                        employer: employer.clone(),
                        amount: adv.amount,
                    }
                    .publish(&env);
                }
                storage::set_advance(&env, &employer, &worker, &adv);
                r
            } else {
                0
            }
        } else {
            0
        };

        let remaining = amount - repaid;
        let ratio_bps = storage::get_ratio(&env, &worker).unwrap_or(cfg.default_ratio_bps);
        let emergency = remaining
            .checked_mul(ratio_bps as i128)
            .ok_or(Error::InvalidAmount)?
            / BPS_DENOM;
        let net = remaining - emergency;

        let token_addr = storage::get_token(&env).ok_or(Error::InvalidConfig)?;
        let token_client = token::TokenClient::new(&env, &token_addr);
        if emergency > 0 {
            token_client.transfer(&employer, env.current_contract_address(), &emergency);
            let vault = storage::get_vault(&env, &worker);
            storage::set_vault(&env, &worker, vault + emergency);
        }
        if net > 0 {
            token_client.transfer(&employer, &worker, &net);
        }

        emp.total_paid += amount;
        if counted {
            emp.deposits += 1;
            if on_time {
                emp.on_time_deposits += 1;
            }
            emp.last_deposit_ledger = now;
            if emp.recent.len() >= RECENT_WINDOW {
                emp.recent.pop_front();
            }
            emp.recent.push_back(amount);

            if stats.first_ledger == 0 {
                stats.first_ledger = now;
            }
            stats.total_deposits += 1;
            if on_time {
                stats.on_time_deposits += 1;
            }
            stats.total_gross += amount;
        }
        storage::set_employment(&env, &employer, &worker, &emp);
        storage::set_stats(&env, &worker, &stats);

        let idx = storage::get_pay_count(&env, &worker);
        let record = PaymentRecord {
            employer: employer.clone(),
            gross: amount,
            repaid,
            emergency,
            net,
            ledger: now,
            timestamp,
            on_time,
            counted,
        };
        storage::set_payment(&env, &worker, idx, &record);
        storage::set_pay_count(&env, &worker, idx + 1);

        SalaryDeposited {
            worker,
            employer,
            gross: amount,
            repaid,
            emergency,
            net,
            on_time,
            counted,
            index: idx,
        }
        .publish(&env);

        Ok(record)
    }

    /// Requests a salary advance up to the worker's credit limit with this employer.
    pub fn request_advance(
        env: Env,
        worker: Address,
        employer: Address,
        amount: i128,
    ) -> Result<Advance, Error> {
        storage::extend_instance(&env);
        worker.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        let emp =
            storage::get_employment(&env, &employer, &worker).ok_or(Error::EmploymentNotFound)?;
        if !emp.active {
            return Err(Error::EmploymentInactive);
        }
        if !emp.accepted {
            return Err(Error::EmploymentNotAccepted);
        }

        let existing = storage::get_advance(&env, &employer, &worker);
        if let Some(ref adv) = existing {
            if matches!(adv.status, AdvanceStatus::Requested | AdvanceStatus::Active) {
                return Err(Error::AdvanceAlreadyOpen);
            }
        }

        ensure_limit_for(&emp, existing.as_ref(), amount)?;

        let advance = Advance {
            employer: employer.clone(),
            worker: worker.clone(),
            amount,
            outstanding: 0,
            status: AdvanceStatus::Requested,
            requested_ledger: env.ledger().sequence(),
            approved_ledger: 0,
        };
        storage::set_advance(&env, &employer, &worker, &advance);

        AdvanceRequested {
            worker,
            employer,
            amount,
        }
        .publish(&env);

        Ok(advance)
    }

    /// Cancels a pending (`Requested`) advance request by the worker.
    pub fn cancel_advance(env: Env, worker: Address, employer: Address) -> Result<(), Error> {
        storage::extend_instance(&env);
        worker.require_auth();
        resolve_pending_advance(&env, &employer, &worker, AdvanceStatus::Cancelled)
    }

    /// Rejects a pending (`Requested`) advance request by the employer.
    pub fn reject_advance(env: Env, employer: Address, worker: Address) -> Result<(), Error> {
        storage::extend_instance(&env);
        employer.require_auth();
        resolve_pending_advance(&env, &employer, &worker, AdvanceStatus::Rejected)
    }

    /// Approves a pending advance, revalidating the limit and transferring employer -> worker.
    pub fn approve_advance(env: Env, employer: Address, worker: Address) -> Result<Advance, Error> {
        storage::extend_instance(&env);
        employer.require_auth();

        let mut adv =
            storage::get_advance(&env, &employer, &worker).ok_or(Error::NoPendingAdvance)?;
        if adv.status != AdvanceStatus::Requested {
            return Err(Error::NoPendingAdvance);
        }

        let emp =
            storage::get_employment(&env, &employer, &worker).ok_or(Error::EmploymentNotFound)?;
        if !emp.active {
            return Err(Error::EmploymentInactive);
        }
        if !emp.accepted {
            return Err(Error::EmploymentNotAccepted);
        }
        ensure_limit_for(&emp, Some(&adv), adv.amount)?;

        let token_addr = storage::get_token(&env).ok_or(Error::InvalidConfig)?;
        token::TokenClient::new(&env, &token_addr).transfer(&employer, &worker, &adv.amount);

        adv.outstanding = adv.amount;
        adv.status = AdvanceStatus::Active;
        adv.approved_ledger = env.ledger().sequence();
        storage::set_advance(&env, &employer, &worker, &adv);

        let mut stats = storage::get_stats(&env, &worker).unwrap_or_else(empty_stats);
        stats.advances_taken += 1;
        stats.total_advanced += adv.amount;
        storage::set_stats(&env, &worker, &stats);

        AdvanceApproved {
            worker,
            employer,
            amount: adv.amount,
        }
        .publish(&env);

        Ok(adv)
    }

    pub fn get_advance(env: Env, employer: Address, worker: Address) -> Option<Advance> {
        storage::extend_instance(&env);
        storage::get_advance(&env, &employer, &worker)
    }

    pub fn get_history(env: Env, worker: Address, start: u32, limit: u32) -> Vec<PaymentRecord> {
        storage::extend_instance(&env);
        let count = storage::get_pay_count(&env, &worker);
        let mut result = Vec::new(&env);
        if start >= count || limit == 0 {
            return result;
        }
        let page = limit.min(MAX_HISTORY_PAGE);
        let end = start.saturating_add(page).min(count);
        for idx in start..end {
            if let Some(record) = storage::get_payment(&env, &worker, idx) {
                result.push_back(record);
            }
        }
        result
    }

    /// Withdraws part or all of the worker's emergency fund and returns the remaining balance.
    pub fn withdraw_emergency(env: Env, worker: Address, amount: i128) -> Result<i128, Error> {
        storage::extend_instance(&env);
        worker.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let vault = storage::get_vault(&env, &worker);
        if amount > vault {
            return Err(Error::InsufficientVault);
        }

        let token_addr = storage::get_token(&env).ok_or(Error::InvalidConfig)?;
        let token_client = token::TokenClient::new(&env, &token_addr);
        token_client.transfer(&env.current_contract_address(), &worker, &amount);

        let remaining = vault - amount;
        storage::set_vault(&env, &worker, remaining);
        EmergencyWithdrawn {
            worker,
            amount,
            remaining,
        }
        .publish(&env);

        Ok(remaining)
    }

    /// Updates the global config (admin only) after validating ratio and grace bounds.
    pub fn set_config(env: Env, config: Config) -> Result<(), Error> {
        storage::extend_instance(&env);
        let admin = storage::get_admin(&env).ok_or(Error::InvalidConfig)?;
        admin.require_auth();

        if config.min_ratio_bps > config.default_ratio_bps
            || config.default_ratio_bps > config.max_ratio_bps
            || config.max_ratio_bps > BPS_DENOM as u32
            || config.grace_bps > BPS_DENOM as u32
            || config.min_period_ledgers == 0
        {
            return Err(Error::InvalidConfig);
        }

        storage::set_config(&env, &config);
        Ok(())
    }

    /// Upgrades the contract wasm executable (admin only).
    pub fn upgrade(env: Env, new_wasm_hash: BytesN<32>) {
        storage::extend_instance(&env);
        let admin = storage::get_admin(&env).unwrap();
        admin.require_auth();
        env.deployer()
            .update_current_contract(ContractExecutable::Wasm(new_wasm_hash));
    }

    pub fn get_vault_balance(env: Env, worker: Address) -> i128 {
        storage::extend_instance(&env);
        storage::get_vault(&env, &worker)
    }

    pub fn get_payment_count(env: Env, worker: Address) -> u32 {
        storage::extend_instance(&env);
        storage::get_pay_count(&env, &worker)
    }

    /// Advance limit for one employment relationship (see 04-credit-model.md).
    pub fn get_credit_limit(env: Env, worker: Address, employer: Address) -> i128 {
        storage::extend_instance(&env);
        let employment = storage::get_employment(&env, &employer, &worker);
        let advance = storage::get_advance(&env, &employer, &worker);
        credit::advance_limit(employment.as_ref(), advance.as_ref())
    }

    /// Portable credit passport aggregating every employment relationship of the worker.
    pub fn get_credit_profile(env: Env, worker: Address) -> CreditProfile {
        storage::extend_instance(&env);
        let stats = storage::get_stats(&env, &worker).unwrap_or_else(empty_stats);
        let vault_balance = storage::get_vault(&env, &worker);
        let now = env.ledger().sequence();
        let tenure_ledgers = if stats.first_ledger == 0 {
            0
        } else {
            now.saturating_sub(stats.first_ledger)
        };
        let result = credit::evaluate(&credit::ScoreInput {
            tenure_ledgers,
            total_deposits: stats.total_deposits,
            on_time_deposits: stats.on_time_deposits,
            total_gross: stats.total_gross,
            advances_taken: stats.advances_taken,
            advances_repaid: stats.advances_repaid,
            vault_balance,
        });

        let mut active_employers = 0u32;
        for employer in storage::get_worker_employers(&env, &worker).iter() {
            if let Some(emp) = storage::get_employment(&env, &employer, &worker) {
                if emp.active && emp.accepted {
                    active_employers += 1;
                }
            }
        }

        CreditProfile {
            worker,
            score: result.score,
            tier: Symbol::new(&env, result.tier.as_str()),
            tenure_ledgers,
            total_deposits: stats.total_deposits,
            on_time_deposits: stats.on_time_deposits,
            punctuality_bps: result.punctuality_bps,
            total_income: stats.total_gross,
            avg_income: result.avg_income,
            advances_taken: stats.advances_taken,
            advances_repaid: stats.advances_repaid,
            repayment_bps: result.repayment_bps,
            tenure_bps: result.tenure_bps,
            savings_bps: result.savings_bps,
            vault_balance,
            active_employers,
            issued_at_ledger: now,
            issued_at_timestamp: env.ledger().timestamp(),
            version: credit::MODEL_VERSION,
        }
    }
}

fn empty_stats() -> WorkerStats {
    WorkerStats {
        first_ledger: 0,
        total_deposits: 0,
        on_time_deposits: 0,
        total_gross: 0,
        advances_taken: 0,
        advances_repaid: 0,
        total_advanced: 0,
    }
}

/// The (employer, worker) relationship when it is an offer still waiting for the worker.
fn pending_offer(env: &Env, employer: &Address, worker: &Address) -> Result<Employment, Error> {
    let employment = storage::get_employment(env, employer, worker).ok_or(Error::NoPendingOffer)?;
    if !employment.active || employment.accepted {
        return Err(Error::NoPendingOffer);
    }
    Ok(employment)
}

fn resolve_pending_advance(
    env: &Env,
    employer: &Address,
    worker: &Address,
    new_status: AdvanceStatus,
) -> Result<(), Error> {
    let mut adv = storage::get_advance(env, employer, worker).ok_or(Error::NoPendingAdvance)?;
    if adv.status != AdvanceStatus::Requested {
        return Err(Error::NoPendingAdvance);
    }
    adv.status = new_status;
    storage::set_advance(env, employer, worker, &adv);
    Ok(())
}

fn ensure_limit_for(
    emp: &Employment,
    advance: Option<&Advance>,
    amount: i128,
) -> Result<(), Error> {
    let limit = credit::advance_limit(Some(emp), advance);
    if limit == 0 {
        return Err(Error::InsufficientHistory);
    }
    if amount > limit {
        return Err(Error::ExceedsCreditLimit);
    }
    Ok(())
}

#[cfg(test)]
mod test;
