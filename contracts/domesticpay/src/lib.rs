#![no_std]

mod errors;
mod events;
mod storage;
mod types;

pub use errors::Error;
pub use types::*;

use soroban_sdk::{contract, contractimpl, Address, Env};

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
}

#[cfg(test)]
mod test;
