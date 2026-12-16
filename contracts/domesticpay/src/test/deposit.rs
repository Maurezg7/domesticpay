use super::setup;
use crate::{
    events::{AdvanceRepaid, SalaryDeposited},
    storage, Advance, AdvanceStatus, DataKey, Error, PaymentRecord, MAX_HISTORY_PAGE,
    MAX_RATIO_BPS, MIN_RATIO_BPS,
};
use soroban_sdk::{
    testutils::{storage::Persistent as _, Address as _, Events as _, Ledger as _},
    vec, Address, Event as _,
};

#[test]
fn deposit_default_and_custom_ratio_splits_balances_stats_and_event() {
    let s = setup();
    s.env.ledger().set_sequence_number(100);
    s.env.ledger().set_timestamp(1_700_000_000);

    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &500_000_000);
    s.contract
        .register_employment(&employer, &worker, &100_000_000, &1_000);

    // Default ratio (10% = 1_000 bps).
    let rec0 = s.contract.deposit_salary(&employer, &worker, &100_000_000);
    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, employer);

    assert_eq!(
        rec0,
        PaymentRecord {
            employer: employer.clone(),
            gross: 100_000_000,
            repaid: 0,
            emergency: 10_000_000,
            net: 90_000_000,
            ledger: 100,
            timestamp: 1_700_000_000,
            on_time: true,
        }
    );
    assert_eq!(rec0.gross, rec0.repaid + rec0.emergency + rec0.net);
    assert_eq!(s.contract.get_vault_balance(&worker), 10_000_000);
    assert_eq!(s.token.balance(&worker), 90_000_000);
    assert_eq!(s.token.balance(&s.contract.address), 10_000_000);
    assert_eq!(s.contract.get_payment_count(&worker), 1);

    let expected_event = SalaryDeposited {
        worker: worker.clone(),
        employer: employer.clone(),
        gross: 100_000_000,
        repaid: 0,
        emergency: 10_000_000,
        net: 90_000_000,
        on_time: true,
        index: 0,
    };
    assert_eq!(events, [expected_event.to_xdr(&s.env, &s.contract.address)]);

    // Custom ratio (25% = 2_500 bps).
    s.contract.set_emergency_fund_ratio(&worker, &2_500);
    s.env.ledger().set_sequence_number(1_100);
    let rec1 = s.contract.deposit_salary(&employer, &worker, &100_000_000);
    assert_eq!(rec1.emergency, 25_000_000);
    assert_eq!(rec1.net, 75_000_000);
    assert_eq!(rec1.gross, rec1.repaid + rec1.emergency + rec1.net);
    assert_eq!(s.contract.get_vault_balance(&worker), 35_000_000);
    assert_eq!(s.token.balance(&worker), 165_000_000);
    assert_eq!(s.token.balance(&s.contract.address), 35_000_000);
    assert_eq!(s.contract.get_payment_count(&worker), 2);
}

#[test]
fn deposit_ratio_at_min_and_max_bounds_keeps_invariant() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &10_000_000);
    s.contract
        .register_employment(&employer, &worker, &1_000, &100);

    s.contract.set_emergency_fund_ratio(&worker, &MIN_RATIO_BPS);
    let r_min = s.contract.deposit_salary(&employer, &worker, &10_000);
    assert_eq!(r_min.emergency, 500);
    assert_eq!(r_min.net, 9_500);
    assert_eq!(r_min.gross, r_min.repaid + r_min.emergency + r_min.net);

    s.contract.set_emergency_fund_ratio(&worker, &MAX_RATIO_BPS);
    let r_max = s.contract.deposit_salary(&employer, &worker, &10_000);
    assert_eq!(r_max.emergency, 3_000);
    assert_eq!(r_max.net, 7_000);
    assert_eq!(r_max.gross, r_max.repaid + r_max.emergency + r_max.net);
    assert_eq!(s.contract.get_vault_balance(&worker), 3_500);
    assert_eq!(s.token.balance(&s.contract.address), 3_500);
}

#[test]
fn deposit_extends_persistent_ttl() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &1_000);
    s.contract
        .register_employment(&employer, &worker, &1_000, &100);
    s.contract.deposit_salary(&employer, &worker, &1_000);

    let ttl = s.env.as_contract(&s.contract.address, || {
        s.env
            .storage()
            .persistent()
            .get_ttl(&DataKey::Vault(worker.clone()))
    });
    assert!(ttl >= storage::TTL_THRESHOLD);
}

#[test]
fn deposit_rounding_odd_amounts_emergency_floors_net_absorbs_remainder() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &10_000);
    s.contract
        .register_employment(&employer, &worker, &100, &100);

    // 10% of 101 = 10.1 -> emergency = 10, net = 91.
    let r1 = s.contract.deposit_salary(&employer, &worker, &101);
    assert_eq!(r1.emergency, 10);
    assert_eq!(r1.net, 91);
    assert_eq!(r1.gross, r1.repaid + r1.emergency + r1.net);

    // 10% of 1 = 0.1 -> emergency = 0, net = 1 (zero transfer to contract skipped cleanly).
    let r2 = s.contract.deposit_salary(&employer, &worker, &1);
    assert_eq!(r2.emergency, 0);
    assert_eq!(r2.net, 1);
    assert_eq!(r2.gross, r2.repaid + r2.emergency + r2.net);

    // 17.77% (1_777 bps) of 999 = 177.5223 -> emergency = 177, net = 822.
    s.contract.set_emergency_fund_ratio(&worker, &1_777);
    let r3 = s.contract.deposit_salary(&employer, &worker, &999);
    assert_eq!(r3.emergency, 177);
    assert_eq!(r3.net, 822);
    assert_eq!(r3.gross, r3.repaid + r3.emergency + r3.net);
    assert_eq!(s.contract.get_vault_balance(&worker), 187);
    assert_eq!(s.token.balance(&s.contract.address), 187);
}

#[test]
fn contract_balance_equals_sum_of_worker_vaults() {
    let s = setup();
    let emp1 = Address::generate(&s.env);
    let emp2 = Address::generate(&s.env);
    let worker1 = Address::generate(&s.env);
    let worker2 = Address::generate(&s.env);

    s.token_admin.mint(&emp1, &1_000_000_000);
    s.token_admin.mint(&emp2, &1_000_000_000);

    s.contract
        .register_employment(&emp1, &worker1, &50_000_000, &100);
    s.contract
        .register_employment(&emp2, &worker1, &30_000_000, &100);
    s.contract
        .register_employment(&emp1, &worker2, &40_000_000, &100);
    s.contract.set_emergency_fund_ratio(&worker2, &2_000);

    s.contract.deposit_salary(&emp1, &worker1, &50_000_003);
    s.contract.deposit_salary(&emp2, &worker1, &30_000_007);
    s.contract.deposit_salary(&emp1, &worker2, &40_000_005);

    let vault_sum = s.contract.get_vault_balance(&worker1) + s.contract.get_vault_balance(&worker2);
    assert_eq!(s.token.balance(&s.contract.address), vault_sum);
}

#[test]
fn deposit_punctuality_with_grace_and_recent_fifo() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &1_000_000_000);

    // period = 100 ledgers; default grace = 20% = 20 ledgers -> on-time up to +120.
    s.contract
        .register_employment(&employer, &worker, &10_000_000, &100);

    // Payment 1 at ledger 10 (first payment is always on time).
    s.env.ledger().set_sequence_number(10);
    assert!(
        s.contract
            .deposit_salary(&employer, &worker, &10_000_000)
            .on_time
    );

    // Payment 2 at exact grace boundary: 10 + 100 + 20 = 130 -> on time.
    s.env.ledger().set_sequence_number(130);
    assert!(
        s.contract
            .deposit_salary(&employer, &worker, &11_000_000)
            .on_time
    );

    // Payment 3 one ledger past grace: 130 + 120 + 1 = 251 -> late.
    s.env.ledger().set_sequence_number(251);
    assert!(
        !s.contract
            .deposit_salary(&employer, &worker, &12_000_000)
            .on_time
    );

    // Payment 4 on time after late payment: 251 + 100 = 351 -> on time; evicts 10M from recent.
    s.env.ledger().set_sequence_number(351);
    assert!(
        s.contract
            .deposit_salary(&employer, &worker, &13_000_000)
            .on_time
    );

    let emp = s.contract.get_employment(&employer, &worker).unwrap();
    assert_eq!(emp.deposits, 4);
    assert_eq!(emp.on_time_deposits, 3);
    assert_eq!(emp.last_deposit_ledger, 351);
    assert_eq!(emp.total_paid, 46_000_000);
    assert_eq!(emp.recent, vec![&s.env, 11_000_000, 12_000_000, 13_000_000]);

    let stats = s
        .env
        .as_contract(&s.contract.address, || storage::get_stats(&s.env, &worker))
        .unwrap();
    assert_eq!(stats.first_ledger, 10);
    assert_eq!(stats.total_deposits, 4);
    assert_eq!(stats.on_time_deposits, 3);
    assert_eq!(stats.total_gross, 46_000_000);
}

#[test]
fn deposit_repays_active_advance_without_transferring_repaid() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &200_000_000);
    s.contract
        .register_employment(&employer, &worker, &100_000_000, &100);

    // Seed an active advance of 120M (employer already transferred 120M when approved).
    s.env.as_contract(&s.contract.address, || {
        storage::set_advance(
            &s.env,
            &employer,
            &worker,
            &Advance {
                employer: employer.clone(),
                worker: worker.clone(),
                amount: 120_000_000,
                outstanding: 120_000_000,
                status: AdvanceStatus::Active,
                requested_ledger: 1,
                approved_ledger: 2,
            },
        );
    });

    // Payment 1 of 100M is fully absorbed by repayment; nothing transferred.
    let emp_before = s.token.balance(&employer);
    let p1 = s.contract.deposit_salary(&employer, &worker, &100_000_000);
    assert_eq!(p1.repaid, 100_000_000);
    assert_eq!(p1.emergency, 0);
    assert_eq!(p1.net, 0);
    assert_eq!(p1.gross, p1.repaid + p1.emergency + p1.net);
    assert_eq!(s.token.balance(&employer), emp_before);
    assert_eq!(s.token.balance(&worker), 0);
    assert_eq!(s.token.balance(&s.contract.address), 0);

    let adv_mid = s
        .env
        .as_contract(&s.contract.address, || {
            storage::get_advance(&s.env, &employer, &worker)
        })
        .unwrap();
    assert_eq!(adv_mid.status, AdvanceStatus::Active);
    assert_eq!(adv_mid.outstanding, 20_000_000);

    // Payment 2 of 100M repays remaining 20M and splits 80M (8M emergency, 72M net).
    let p2 = s.contract.deposit_salary(&employer, &worker, &100_000_000);
    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    assert_eq!(p2.repaid, 20_000_000);
    assert_eq!(p2.emergency, 8_000_000);
    assert_eq!(p2.net, 72_000_000);
    assert_eq!(p2.gross, p2.repaid + p2.emergency + p2.net);
    assert_eq!(s.token.balance(&employer), emp_before - 80_000_000);
    assert_eq!(s.token.balance(&worker), 72_000_000);
    assert_eq!(s.token.balance(&s.contract.address), 8_000_000);

    let adv_done = s
        .env
        .as_contract(&s.contract.address, || {
            storage::get_advance(&s.env, &employer, &worker)
        })
        .unwrap();
    assert_eq!(adv_done.status, AdvanceStatus::Repaid);
    assert_eq!(adv_done.outstanding, 0);

    let stats = s
        .env
        .as_contract(&s.contract.address, || storage::get_stats(&s.env, &worker))
        .unwrap();
    assert_eq!(stats.advances_repaid, 1);

    let expected_repaid = AdvanceRepaid {
        worker: worker.clone(),
        employer: employer.clone(),
        amount: 120_000_000,
    };
    let expected_salary = SalaryDeposited {
        worker,
        employer,
        gross: 100_000_000,
        repaid: 20_000_000,
        emergency: 8_000_000,
        net: 72_000_000,
        on_time: true,
        index: 1,
    };
    assert_eq!(
        events,
        [
            expected_repaid.to_xdr(&s.env, &s.contract.address),
            expected_salary.to_xdr(&s.env, &s.contract.address),
        ]
    );
}

#[test]
fn history_pagination_bounds_and_max_page_cap() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    let total_payments = MAX_HISTORY_PAGE + 5;
    s.token_admin
        .mint(&employer, &(total_payments as i128 * 2_000));
    s.contract
        .register_employment(&employer, &worker, &1_000, &10);

    assert_eq!(s.contract.get_payment_count(&worker), 0);
    assert!(s.contract.get_history(&worker, &0, &10).is_empty());

    for i in 0..total_payments {
        s.env.ledger().set_sequence_number(i + 1);
        s.contract
            .deposit_salary(&employer, &worker, &(1_000 + i as i128));
    }

    assert_eq!(s.contract.get_payment_count(&worker), total_payments);

    // limit > MAX_HISTORY_PAGE is capped to MAX_HISTORY_PAGE.
    let page0 = s
        .contract
        .get_history(&worker, &0, &(MAX_HISTORY_PAGE + 20));
    assert_eq!(page0.len(), MAX_HISTORY_PAGE);
    assert_eq!(page0.get(0).unwrap().gross, 1_000);
    assert_eq!(
        page0.get(MAX_HISTORY_PAGE - 1).unwrap().gross,
        1_000 + (MAX_HISTORY_PAGE - 1) as i128
    );

    // Remaining 5 items starting at MAX_HISTORY_PAGE.
    let page1 = s.contract.get_history(&worker, &MAX_HISTORY_PAGE, &10);
    assert_eq!(page1.len(), 5);
    assert_eq!(
        page1.get(0).unwrap().gross,
        1_000 + MAX_HISTORY_PAGE as i128
    );
    assert_eq!(
        page1.get(4).unwrap().gross,
        1_000 + (total_payments - 1) as i128
    );

    // start >= count returns empty; limit == 0 returns empty.
    assert!(s
        .contract
        .get_history(&worker, &total_payments, &10)
        .is_empty());
    assert!(s
        .contract
        .get_history(&worker, &(total_payments + 10), &10)
        .is_empty());
    assert!(s.contract.get_history(&worker, &0, &0).is_empty());
}

#[test]
fn deposit_errors_and_getter_auth() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    // Getters require no auth.
    let _ = s.contract.get_history(&worker, &0, &10);
    let _ = s.contract.get_vault_balance(&worker);
    let _ = s.contract.get_payment_count(&worker);
    assert!(s.env.auths().is_empty());

    // Not found.
    assert_eq!(
        s.contract.try_deposit_salary(&employer, &worker, &1_000),
        Err(Ok(Error::EmploymentNotFound))
    );

    // Invalid amount (0 and negative).
    s.contract
        .register_employment(&employer, &worker, &1_000, &10);
    assert_eq!(
        s.contract.try_deposit_salary(&employer, &worker, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract.try_deposit_salary(&employer, &worker, &-500),
        Err(Ok(Error::InvalidAmount))
    );

    // Inactive employment.
    s.contract.end_employment(&employer, &worker);
    assert_eq!(
        s.contract.try_deposit_salary(&employer, &worker, &1_000),
        Err(Ok(Error::EmploymentInactive))
    );
}
