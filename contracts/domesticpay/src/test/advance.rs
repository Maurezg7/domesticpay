use super::{setup, Setup};
use crate::{
    events::{AdvanceApproved, AdvanceRepaid, AdvanceRequested, SalaryDeposited},
    storage, Advance, AdvanceStatus, Error,
};
use soroban_sdk::{
    testutils::{Address as _, Events as _, Ledger as _},
    Address, Event as _,
};

const USDC: i128 = 10_000_000;
const SALARY: i128 = 300 * USDC;
const PERIOD: u32 = 100;

fn seed_deposits(s: &Setup, employer: &Address, worker: &Address, count: u32, start_ledger: u32) {
    for i in 0..count {
        s.env
            .ledger()
            .set_sequence_number(start_ledger + i * PERIOD);
        s.contract.deposit_salary(employer, worker, &SALARY);
    }
}

#[test]
fn advance_full_lifecycle_partial_then_full_repayment() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(2_000 * USDC));

    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);
    // 3 on-time deposits of 300 USDC -> 40% limit = 120 USDC.
    seed_deposits(&s, &employer, &worker, 3, 100);
    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 120 * USDC);
    assert_eq!(s.contract.get_advance(&employer, &worker), None);

    // 1. Worker requests 120 USDC.
    s.env.ledger().set_sequence_number(350);
    let req = s
        .contract
        .request_advance(&worker, &employer, &(120 * USDC));
    let req_events = s.env.events().all().filter_by_contract(&s.contract.address);
    let req_auths = s.env.auths();
    assert_eq!(req_auths.len(), 1);
    assert_eq!(req_auths[0].0, worker);
    assert_eq!(
        req,
        Advance {
            employer: employer.clone(),
            worker: worker.clone(),
            amount: 120 * USDC,
            outstanding: 0,
            status: AdvanceStatus::Requested,
            requested_ledger: 350,
            approved_ledger: 0,
        }
    );
    assert_eq!(
        s.contract.get_advance(&employer, &worker),
        Some(req.clone())
    );
    assert!(s.env.auths().is_empty());
    assert_eq!(
        req_events,
        [AdvanceRequested {
            worker: worker.clone(),
            employer: employer.clone(),
            amount: 120 * USDC,
        }
        .to_xdr(&s.env, &s.contract.address)]
    );

    // 2. Employer approves; transfers 120 USDC employer -> worker and updates stats.
    s.env.ledger().set_sequence_number(360);
    let emp_bal_before = s.token.balance(&employer);
    let wrk_bal_before = s.token.balance(&worker);
    let approved = s.contract.approve_advance(&employer, &worker);
    let app_events = s.env.events().all().filter_by_contract(&s.contract.address);
    let app_auths = s.env.auths();
    assert_eq!(app_auths.len(), 1);
    assert_eq!(app_auths[0].0, employer);
    assert_eq!(
        approved,
        Advance {
            employer: employer.clone(),
            worker: worker.clone(),
            amount: 120 * USDC,
            outstanding: 120 * USDC,
            status: AdvanceStatus::Active,
            requested_ledger: 350,
            approved_ledger: 360,
        }
    );
    assert_eq!(s.token.balance(&employer), emp_bal_before - 120 * USDC);
    assert_eq!(s.token.balance(&worker), wrk_bal_before + 120 * USDC);
    assert_eq!(
        app_events,
        [AdvanceApproved {
            worker: worker.clone(),
            employer: employer.clone(),
            amount: 120 * USDC,
        }
        .to_xdr(&s.env, &s.contract.address)]
    );

    let stats_mid = s
        .env
        .as_contract(&s.contract.address, || storage::get_stats(&s.env, &worker))
        .unwrap();
    assert_eq!(stats_mid.advances_taken, 1);
    assert_eq!(stats_mid.advances_repaid, 0);
    assert_eq!(stats_mid.total_advanced, 120 * USDC);

    // Cannot end employment while debt > 0.
    assert_eq!(
        s.contract.try_end_employment(&employer, &worker),
        Err(Ok(Error::AdvanceAlreadyOpen))
    );

    // 3. Partial repayment: deposit 80 USDC -> all 80 USDC repaid, 40 USDC left.
    s.env.ledger().set_sequence_number(400);
    let p1 = s.contract.deposit_salary(&employer, &worker, &(80 * USDC));
    assert_eq!(p1.repaid, 80 * USDC);
    assert_eq!(p1.emergency, 0);
    assert_eq!(p1.net, 0);
    let adv_partial = s.contract.get_advance(&employer, &worker).unwrap();
    assert_eq!(adv_partial.status, AdvanceStatus::Active);
    assert_eq!(adv_partial.outstanding, 40 * USDC);

    // Still blocked from ending employment with remaining 40 USDC debt.
    assert_eq!(
        s.contract.try_end_employment(&employer, &worker),
        Err(Ok(Error::AdvanceAlreadyOpen))
    );

    // 4. Full repayment on next deposit of 300 USDC -> 40 repaid, status Repaid, advances_repaid += 1.
    s.env.ledger().set_sequence_number(500);
    let p2 = s.contract.deposit_salary(&employer, &worker, &SALARY);
    let rep_events = s.env.events().all().filter_by_contract(&s.contract.address);
    assert_eq!(p2.repaid, 40 * USDC);
    assert_eq!(p2.emergency, 26 * USDC);
    assert_eq!(p2.net, 234 * USDC);
    assert_eq!(p2.gross, p2.repaid + p2.emergency + p2.net);

    let adv_done = s.contract.get_advance(&employer, &worker).unwrap();
    assert_eq!(adv_done.status, AdvanceStatus::Repaid);
    assert_eq!(adv_done.outstanding, 0);

    let profile = s.contract.get_credit_profile(&worker);
    assert_eq!(profile.advances_taken, 1);
    assert_eq!(profile.advances_repaid, 1);
    assert_eq!(profile.repayment_bps, 10_000);

    assert_eq!(
        rep_events,
        [
            AdvanceRepaid {
                worker: worker.clone(),
                employer: employer.clone(),
                amount: 120 * USDC,
            }
            .to_xdr(&s.env, &s.contract.address),
            SalaryDeposited {
                worker: worker.clone(),
                employer: employer.clone(),
                gross: SALARY,
                repaid: 40 * USDC,
                emergency: 26 * USDC,
                net: 234 * USDC,
                on_time: true,
                index: 4,
            }
            .to_xdr(&s.env, &s.contract.address),
        ]
    );

    // Ending employment succeeds once repaid, and before that a new advance could be requested.
    s.contract.end_employment(&employer, &worker);
    assert!(
        !s.contract
            .get_employment(&employer, &worker)
            .unwrap()
            .active
    );
}

#[test]
fn deposit_equal_to_active_advance_fully_repays_without_transfers() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(3_000 * USDC));
    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);
    // 6 on-time deposits -> 50% limit = 150 USDC.
    seed_deposits(&s, &employer, &worker, 6, 100);
    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 150 * USDC);

    s.env.ledger().set_sequence_number(700);
    s.contract
        .request_advance(&worker, &employer, &(150 * USDC));
    s.contract.approve_advance(&employer, &worker);

    let employer_before = s.token.balance(&employer);
    let worker_before = s.token.balance(&worker);
    // Deposit exactly equal to the advance outstanding.
    s.env.ledger().set_sequence_number(800);
    let rec = s.contract.deposit_salary(&employer, &worker, &(150 * USDC));
    assert_eq!(rec.repaid, 150 * USDC);
    assert_eq!(rec.emergency, 0);
    assert_eq!(rec.net, 0);
    assert_eq!(rec.gross, rec.repaid + rec.emergency + rec.net);
    assert_eq!(s.token.balance(&employer), employer_before);
    assert_eq!(s.token.balance(&worker), worker_before);

    let adv = s.contract.get_advance(&employer, &worker).unwrap();
    assert_eq!(adv.status, AdvanceStatus::Repaid);
    assert_eq!(adv.outstanding, 0);
    assert_eq!(s.contract.get_credit_profile(&worker).advances_repaid, 1);
}

#[test]
fn cancel_advance_transitions_and_allows_new_request() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(1_000 * USDC));
    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);
    seed_deposits(&s, &employer, &worker, 2, 100);

    s.contract.request_advance(&worker, &employer, &(50 * USDC));
    s.contract.cancel_advance(&worker, &employer);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, worker);

    let adv = s.contract.get_advance(&employer, &worker).unwrap();
    assert_eq!(adv.status, AdvanceStatus::Cancelled);

    assert_eq!(
        s.contract.try_cancel_advance(&worker, &employer),
        Err(Ok(Error::NoPendingAdvance))
    );
    assert_eq!(
        s.contract.try_approve_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );

    // Worker can request again after cancellation.
    let re_req = s.contract.request_advance(&worker, &employer, &(60 * USDC));
    assert_eq!(re_req.status, AdvanceStatus::Requested);
    assert_eq!(re_req.amount, 60 * USDC);
}

#[test]
fn reject_advance_transitions_and_allows_new_request() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(1_000 * USDC));
    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);
    seed_deposits(&s, &employer, &worker, 2, 100);

    s.contract.request_advance(&worker, &employer, &(50 * USDC));
    s.contract.reject_advance(&employer, &worker);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, employer);

    let adv = s.contract.get_advance(&employer, &worker).unwrap();
    assert_eq!(adv.status, AdvanceStatus::Rejected);

    assert_eq!(
        s.contract.try_reject_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );
    assert_eq!(
        s.contract.try_approve_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );

    // Worker can request again after rejection.
    let re_req = s.contract.request_advance(&worker, &employer, &(40 * USDC));
    assert_eq!(re_req.status, AdvanceStatus::Requested);
}

#[test]
fn no_pending_advance_when_missing_or_active() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(1_000 * USDC));
    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);
    seed_deposits(&s, &employer, &worker, 2, 100);

    // None in storage -> NoPendingAdvance.
    assert_eq!(
        s.contract.try_cancel_advance(&worker, &employer),
        Err(Ok(Error::NoPendingAdvance))
    );
    assert_eq!(
        s.contract.try_reject_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );
    assert_eq!(
        s.contract.try_approve_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );

    // Active advance -> cannot cancel, reject, or re-approve.
    s.contract.request_advance(&worker, &employer, &(50 * USDC));
    s.contract.approve_advance(&employer, &worker);
    assert_eq!(
        s.contract.try_cancel_advance(&worker, &employer),
        Err(Ok(Error::NoPendingAdvance))
    );
    assert_eq!(
        s.contract.try_reject_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );
    assert_eq!(
        s.contract.try_approve_advance(&employer, &worker),
        Err(Ok(Error::NoPendingAdvance))
    );
}

#[test]
fn approve_revalidates_credit_limit_when_punctuality_drops() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(2_000 * USDC));
    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);

    // 3 on-time deposits at ledgers 100, 200, 300 -> 40% limit = 120 USDC.
    seed_deposits(&s, &employer, &worker, 3, 100);
    s.contract
        .request_advance(&worker, &employer, &(100 * USDC));

    // A late deposit at ledger 500 (grace expired at 420) drops punctuality to 3/4 = 75% < 80%,
    // halving the limit factor from 40% to 20% -> new limit = 60 USDC.
    s.env.ledger().set_sequence_number(500);
    s.contract.deposit_salary(&employer, &worker, &SALARY);
    assert_eq!(s.contract.get_credit_limit(&worker, &employer), 60 * USDC);

    let emp_bal_before = s.token.balance(&employer);
    assert_eq!(
        s.contract.try_approve_advance(&employer, &worker),
        Err(Ok(Error::ExceedsCreditLimit))
    );
    assert_eq!(s.token.balance(&employer), emp_bal_before);
    assert_eq!(
        s.contract.get_advance(&employer, &worker).unwrap().status,
        AdvanceStatus::Requested
    );
}

#[test]
fn request_advance_validations_and_open_advance_guard() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(1_000 * USDC));

    // Invalid amount and missing employment.
    assert_eq!(
        s.contract.try_request_advance(&worker, &employer, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract.try_request_advance(&worker, &employer, &-10),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract.try_request_advance(&worker, &employer, &USDC),
        Err(Ok(Error::EmploymentNotFound))
    );

    // 0 or 1 deposit -> limit == 0 -> InsufficientHistory.
    s.contract
        .register_employment(&employer, &worker, &SALARY, &PERIOD);
    assert_eq!(
        s.contract.try_request_advance(&worker, &employer, &USDC),
        Err(Ok(Error::InsufficientHistory))
    );
    seed_deposits(&s, &employer, &worker, 1, 100);
    assert_eq!(
        s.contract.try_request_advance(&worker, &employer, &USDC),
        Err(Ok(Error::InsufficientHistory))
    );

    // 2 deposits -> limit = 75 USDC; > 75 USDC -> ExceedsCreditLimit.
    seed_deposits(&s, &employer, &worker, 1, 200);
    assert_eq!(
        s.contract
            .try_request_advance(&worker, &employer, &(75 * USDC + 1)),
        Err(Ok(Error::ExceedsCreditLimit))
    );

    // Requested blocks another request; Active also blocks another request.
    s.contract.request_advance(&worker, &employer, &(50 * USDC));
    assert_eq!(
        s.contract
            .try_request_advance(&worker, &employer, &(10 * USDC)),
        Err(Ok(Error::AdvanceAlreadyOpen))
    );
    s.contract.approve_advance(&employer, &worker);
    assert_eq!(
        s.contract
            .try_request_advance(&worker, &employer, &(10 * USDC)),
        Err(Ok(Error::AdvanceAlreadyOpen))
    );

    // Inactive employment rejects new requests (after repaying).
    s.env.ledger().set_sequence_number(300);
    s.contract.deposit_salary(&employer, &worker, &SALARY);
    s.contract.end_employment(&employer, &worker);
    assert_eq!(
        s.contract
            .try_request_advance(&worker, &employer, &(10 * USDC)),
        Err(Ok(Error::EmploymentInactive))
    );
}
