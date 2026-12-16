//! Wiring tests for `get_credit_limit` / `get_credit_profile` (formulas live in credit.rs).

use super::{register_accepted, setup};
use crate::DAY_LEDGERS;
use soroban_sdk::{testutils::Address as _, testutils::Ledger as _, Address, Symbol};

/// Biweekly pay period.
const PERIOD: u32 = 15 * DAY_LEDGERS;

/// 1 USDC with 7 decimals.
const USDC: i128 = 10_000_000;
/// Reference salary from the credit model document: 300 USDC.
const SALARY: i128 = 300 * USDC;

/// Caso A: two biweekly on-time deposits, read 30 days after the first one
/// (default 10% ratio leaves 60 USDC in the vault).
#[test]
fn profile_and_limit_match_case_a() {
    let s = setup();
    let worker = Address::generate(&s.env);
    let employer = Address::generate(&s.env);
    s.env.ledger().set_sequence_number(100);
    s.token_admin.mint(&employer, &(1_000 * USDC));
    register_accepted(&s, &employer, &worker, &SALARY, &PERIOD);

    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 0);

    s.contract.deposit_salary(&employer, &worker, &SALARY);
    s.env.ledger().set_sequence_number(100 + PERIOD);
    s.contract.deposit_salary(&employer, &worker, &SALARY);
    s.env.ledger().set_sequence_number(100 + 2 * PERIOD);

    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 75 * USDC);

    let profile = s.contract.get_credit_profile(&worker);
    assert_eq!(profile.worker, worker);
    assert_eq!(profile.score, 611);
    assert_eq!(profile.tier, Symbol::new(&s.env, "C"));
    assert_eq!(profile.tenure_ledgers, 2 * PERIOD);
    assert_eq!(profile.total_deposits, 2);
    assert_eq!(profile.on_time_deposits, 2);
    assert_eq!(profile.punctuality_bps, 10_000);
    assert_eq!(profile.total_income, 600 * USDC);
    assert_eq!(profile.avg_income, SALARY);
    assert_eq!(profile.advances_taken, 0);
    assert_eq!(profile.advances_repaid, 0);
    assert_eq!(profile.repayment_bps, 6_000);
    // Case A of 04-credit-model.md: T = 30 days / 180 days, S = 60 / 300.
    assert_eq!(profile.tenure_bps, 1_666);
    assert_eq!(profile.savings_bps, 2_000);
    assert_eq!(profile.vault_balance, 60 * USDC);
    assert_eq!(profile.active_employers, 1);
    assert_eq!(profile.version, 2);
    assert_eq!(profile.issued_at_ledger, 100 + 2 * PERIOD);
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
    assert_eq!(profile.version, 2);
}

/// Paying many times inside one period moves money but adds no history.
#[test]
fn extra_payments_in_the_same_period_are_not_scored() {
    let s = setup();
    let worker = Address::generate(&s.env);
    let employer = Address::generate(&s.env);
    s.env.ledger().set_sequence_number(100);
    s.token_admin.mint(&employer, &(10_000 * USDC));
    register_accepted(&s, &employer, &worker, &SALARY, &PERIOD);

    let first = s.contract.deposit_salary(&employer, &worker, &SALARY);
    assert!(first.counted);
    for _ in 0..5 {
        let extra = s.contract.deposit_salary(&employer, &worker, &SALARY);
        assert!(!extra.counted);
        assert_eq!(extra.gross, extra.repaid + extra.emergency + extra.net);
    }

    let profile = s.contract.get_credit_profile(&worker);
    assert_eq!(profile.total_deposits, 1);
    assert_eq!(profile.total_income, SALARY);
    assert_eq!(profile.tier, Symbol::new(&s.env, "NEW"));
    assert_eq!(s.contract.get_payment_count(&worker), 6);
    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 0);
    // The emergency fund still receives its share of every payment.
    assert_eq!(profile.vault_balance, 6 * 30 * USDC);

    // Paying up to the grace window early opens the next period.
    let grace = PERIOD / 5; // default grace: 20% of the period
    s.env.ledger().set_sequence_number(100 + PERIOD - grace);
    assert!(
        s.contract
            .deposit_salary(&employer, &worker, &SALARY)
            .counted
    );
    assert_eq!(s.contract.get_credit_profile(&worker).total_deposits, 2);
}
