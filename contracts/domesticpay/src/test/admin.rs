use super::setup;
use crate::Config;
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    Address, Bytes, Env, IntoVal,
};

/// Minimal valid contract wasm: header + `contractenvmetav0` custom section.
fn minimal_wasm(env: &Env) -> Bytes {
    let mut wasm = [0u8; 40];
    wasm[..8].copy_from_slice(&[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
    wasm[8] = 0x00; // custom section id
    wasm[9] = 0x1e; // content length: 1 + 17 + 12
    wasm[10] = 17; // name length
    wasm[11..28].copy_from_slice(b"contractenvmetav0");
    // Bytes 28..40 are the interface version: kind 0, protocol 0, pre-release 0.
    Bytes::from_slice(env, &wasm)
}

#[test]
fn set_config_updates_config_and_requires_admin_auth() {
    let s = setup();
    let config = Config {
        min_ratio_bps: 200,
        max_ratio_bps: 5_000,
        default_ratio_bps: 1_500,
        grace_bps: 1_000,
        min_period_ledgers: 1,
    };

    s.contract.set_config(&config);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, s.admin);
    assert_eq!(s.contract.get_config(), config);
}

#[test]
fn set_config_validates_bounds() {
    let s = setup();

    let invalid = [
        // min > default
        Config {
            min_ratio_bps: 2_000,
            max_ratio_bps: 3_000,
            default_ratio_bps: 1_000,
            grace_bps: 2_000,
            min_period_ledgers: 1,
        },
        // default > max
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 3_000,
            default_ratio_bps: 4_000,
            grace_bps: 2_000,
            min_period_ledgers: 1,
        },
        // max > 10_000
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 10_001,
            default_ratio_bps: 1_000,
            grace_bps: 2_000,
            min_period_ledgers: 1,
        },
        // min period 0
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 3_000,
            default_ratio_bps: 1_000,
            grace_bps: 2_000,
            min_period_ledgers: 0,
        },
        // grace > 10_000
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 3_000,
            default_ratio_bps: 1_000,
            grace_bps: 10_001,
            min_period_ledgers: 1,
        },
    ];

    for config in invalid {
        assert_eq!(
            s.contract.try_set_config(&config),
            Err(Ok(crate::Error::InvalidConfig))
        );
    }

    // Exact boundaries succeed.
    let boundary = Config {
        min_ratio_bps: 0,
        max_ratio_bps: 10_000,
        default_ratio_bps: 10_000,
        grace_bps: 10_000,
        min_period_ledgers: 1,
    };
    s.contract.set_config(&boundary);
    assert_eq!(s.contract.get_config(), boundary);
}

#[test]
fn non_admin_cannot_call_set_config() {
    let s = setup();
    let non_admin = Address::generate(&s.env);
    let config = Config {
        min_ratio_bps: 500,
        max_ratio_bps: 3_000,
        default_ratio_bps: 1_000,
        grace_bps: 2_000,
        min_period_ledgers: 1,
    };

    s.env.mock_auths(&[MockAuth {
        address: &non_admin,
        invoke: &MockAuthInvoke {
            contract: &s.contract.address,
            fn_name: "set_config",
            args: (config.clone(),).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);

    assert!(s.contract.try_set_config(&config).is_err());
    assert_eq!(
        s.contract.get_config(),
        Config {
            min_ratio_bps: 500,
            max_ratio_bps: 3_000,
            default_ratio_bps: 1_000,
            grace_bps: 2_000,
            min_period_ledgers: 1,
        }
    );
}

#[test]
fn upgrade_requires_admin_auth() {
    let s = setup();
    let hash = s.env.deployer().upload_contract_wasm(minimal_wasm(&s.env));

    s.contract.upgrade(&hash);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, s.admin);
}

#[test]
#[should_panic]
fn non_admin_cannot_call_upgrade() {
    let s = setup();
    let non_admin = Address::generate(&s.env);
    let hash = s.env.deployer().upload_contract_wasm(minimal_wasm(&s.env));

    s.env.mock_auths(&[MockAuth {
        address: &non_admin,
        invoke: &MockAuthInvoke {
            contract: &s.contract.address,
            fn_name: "upgrade",
            args: (hash.clone(),).into_val(&s.env),
            sub_invokes: &[],
        },
    }]);
    s.contract.upgrade(&hash);
}
