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

/// Env with mocked auths, a test USDC (SAC) and a deployed DomesticPay.
pub fn setup<'a>() -> Setup<'a> {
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
