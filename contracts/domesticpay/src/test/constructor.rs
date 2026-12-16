use super::{setup, setup_default};
use crate::{storage::TTL_THRESHOLD, Config};
use soroban_sdk::testutils::storage::Instance as _;

#[test]
fn constructor_stores_token() {
    let s = setup();
    assert_eq!(s.contract.token(), s.token.address);
}

#[test]
fn constructor_stores_default_config() {
    let s = setup_default();
    assert_eq!(
        s.contract.get_config(),
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 3_000,
            default_ratio_bps: 1_000,
            grace_bps: 2_000,
            min_period_ledgers: 17_280,
        }
    );
}

#[test]
fn constructor_extends_instance_ttl() {
    let s = setup();
    let ttl = s
        .env
        .as_contract(&s.contract.address, || s.env.storage().instance().get_ttl());
    assert!(ttl >= TTL_THRESHOLD);
}
