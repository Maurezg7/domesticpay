use super::setup;
use crate::Config;

#[test]
fn constructor_stores_token() {
    let s = setup();
    assert_eq!(s.contract.token(), s.token.address);
}

#[test]
fn constructor_stores_default_config() {
    let s = setup();
    assert_eq!(
        s.contract.get_config(),
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 3_000,
            default_ratio_bps: 1_000,
            grace_bps: 2_000,
        }
    );
}
