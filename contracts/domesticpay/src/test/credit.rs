//! Wiring tests for `get_credit_limit` / `get_credit_profile` (formulas live in credit.rs).

use super::setup;
use soroban_sdk::{testutils::Address as _, testutils::Ledger as _, Address, Symbol};

/// 1 USDC with 7 decimals.
const USDC: i128 = 10_000_000;
/// Reference salary from the credit model document: 300 USDC.
const SALARY: i128 = 300 * USDC;

/// Caso A after two on-time deposits: default 10% ratio leaves 60 USDC in the vault.
#[test]
fn profile_and_limit_match_case_a() {
    let s = setup();
    let worker = Address::generate(&s.env);
    let employer = Address::generate(&s.env);
    s.env.ledger().set_sequence_number(100);
    s.token_admin.mint(&employer, &(1_000 * USDC));
    s.contract
        .register_employment(&employer, &worker, &SALARY, &17_280);

    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 0);

    s.contract.deposit_salary(&employer, &worker, &SALARY);
    s.contract.deposit_salary(&employer, &worker, &SALARY);

    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 75 * USDC);

    let profile = s.contract.get_credit_profile(&worker);
    assert_eq!(profile.worker, worker);
    assert_eq!(profile.score, 611);
    assert_eq!(profile.tier, Symbol::new(&s.env, "C"));
    assert_eq!(profile.tenure_ledgers, 0);
    assert_eq!(profile.total_deposits, 2);
    assert_eq!(profile.on_time_deposits, 2);
    assert_eq!(profile.punctuality_bps, 10_000);
    assert_eq!(profile.total_income, 600 * USDC);
    assert_eq!(profile.avg_income, SALARY);
    assert_eq!(profile.advances_taken, 0);
    assert_eq!(profile.advances_repaid, 0);
    assert_eq!(profile.repayment_bps, 6_000);
    // Case A of 04-credit-model.md: T = 2 * 10_000 / 12, S = 60 / 300.
    assert_eq!(profile.tenure_bps, 1_666);
    assert_eq!(profile.savings_bps, 2_000);
    assert_eq!(profile.vault_balance, 60 * USDC);
    assert_eq!(profile.active_employers, 1);
    assert_eq!(profile.version, 1);
    assert_eq!(profile.issued_at_ledger, 100);
    assert_eq!(profile.issued_at_timestamp, s.env.ledger().timestamp());
}

#[test]
fn unknown_worker_is_new_with_no_limit() {
    let s = setup();
    let worker = Address::generate(&s.env);
    let employer = Address::generate(&s.env);

    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 0);

    let profile = s.contract.get_credit_profile(&worker);
    // P=0, T=0, R=6_000 (neutral), S=0 -> 150.
    assert_eq!(profile.score, 150);
    assert_eq!(profile.tier, Symbol::new(&s.env, "NEW"));
    assert_eq!(profile.total_deposits, 0);
    assert_eq!(profile.tenure_ledgers, 0);
    assert_eq!(profile.active_employers, 0);
    assert_eq!(profile.version, 1);
}
