mod admin;
mod advance;
mod constructor;
mod credit;
mod deposit;
mod emergency;
mod employment;

use crate::{DomesticPay, DomesticPayClient};
use soroban_sdk::{
    testutils::Address as _,
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};

// Some fields are only read by feature tests added in later tasks.
#[allow(dead_code)]
pub struct Setup<'a> {
    pub env: Env,
    pub admin: Address,
    pub contract: DomesticPayClient<'a>,
    pub token: TokenClient<'a>,
    pub token_admin: StellarAssetClient<'a>,
}

/// Like `setup_default`, with the minimum pay period lowered to 1 ledger so tests can
/// use short periods (the constructor default is one day).
pub fn setup<'a>() -> Setup<'a> {
    let s = setup_default();
    let mut config = s.contract.get_config();
    config.min_period_ledgers = 1;
    s.contract.set_config(&config);
    s
}

/// Registers the relationship and has the worker accept it, so it can be paid.
pub fn register_accepted(
    s: &Setup,
    employer: &Address,
    worker: &Address,
    salary: &i128,
    period_ledgers: &u32,
) {
    s.contract
        .register_employment(employer, worker, salary, period_ledgers);
    s.contract.accept_employment(worker, employer);
}

/// Env with mocked auths, a test USDC (SAC) and a deployed DomesticPay (constructor config).
pub fn setup_default<'a>() -> Setup<'a> {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token_addr = sac.address();
    let contract_id = env.register(DomesticPay, (admin.clone(), token_addr.clone()));
    Setup {
        contract: DomesticPayClient::new(&env, &contract_id),
        token: TokenClient::new(&env, &token_addr),
        token_admin: StellarAssetClient::new(&env, &token_addr),
        admin,
        env,
    }
}
