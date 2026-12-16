use super::{register_accepted, setup, setup_default};
use crate::{
    events::{EmploymentAccepted, EmploymentDeclined, EmploymentRegistered, RatioUpdated},
    storage, Advance, AdvanceStatus, Employment, Error, DEFAULT_RATIO_BPS, MAX_PENDING_OFFERS,
    MAX_RATIO_BPS, MIN_PERIOD_LEDGERS, MIN_RATIO_BPS,
};
use soroban_sdk::{
    testutils::{Address as _, Events as _, Ledger as _},
    vec, Address, Event as _,
};

#[test]
fn register_employment_creates_pending_offer_and_emits_event() {
    let s = setup();
    s.env.ledger().set_sequence_number(42);
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    assert_eq!(s.contract.get_employment(&employer, &worker), None);
    assert!(s.contract.get_employers(&worker).is_empty());

    s.contract
        .register_employment(&employer, &worker, &80_000_000, &24);

    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, employer);

    let emp = s.contract.get_employment(&employer, &worker).unwrap();
    assert_eq!(
        emp,
        Employment {
            employer: employer.clone(),
            worker: worker.clone(),
            salary: 80_000_000,
            period_ledgers: 24,
            start_ledger: 42,
            last_deposit_ledger: 0,
            deposits: 0,
            on_time_deposits: 0,
            total_paid: 0,
            recent: vec![&s.env],
            active: true,
            accepted: false,
        }
    );

    // Only an offer: it is not part of the worker's relationships until she accepts.
    assert!(s.contract.get_employers(&worker).is_empty());
    assert_eq!(
        s.contract.get_pending_employers(&worker),
        vec![&s.env, employer.clone()]
    );

    let expected = EmploymentRegistered {
        worker,
        employer,
        salary: 80_000_000,
        period_ledgers: 24,
    };
    assert_eq!(events, [expected.to_xdr(&s.env, &s.contract.address)]);
}

#[test]
fn register_employment_multiple_employers_no_duplicates_on_reactivate() {
    let s = setup();
    let employer1 = Address::generate(&s.env);
    let employer2 = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    register_accepted(&s, &employer1, &worker, &80_000_000, &24);
    register_accepted(&s, &employer2, &worker, &40_000_000, &24);

    s.contract.end_employment(&employer1, &worker);
    s.contract
        .register_employment(&employer1, &worker, &90_000_000, &48);

    let employers = s.contract.get_employers(&worker);
    assert_eq!(employers, vec![&s.env, employer1.clone(), employer2]);
    // New terms wait for the worker again.
    assert_eq!(
        s.contract.get_pending_employers(&worker),
        vec![&s.env, employer1]
    );
}

#[test]
fn register_employment_reactivation_preserves_history() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    s.contract
        .register_employment(&employer, &worker, &80_000_000, &24);

    // Seed accumulated history into employment storage as if deposits occurred.
    let seeded = Employment {
        employer: employer.clone(),
        worker: worker.clone(),
        salary: 80_000_000,
        period_ledgers: 24,
        start_ledger: 10,
        last_deposit_ledger: 58,
        deposits: 2,
        on_time_deposits: 2,
        total_paid: 160_000_000,
        recent: vec![&s.env, 80_000_000, 80_000_000],
        active: true,
        accepted: true,
    };
    s.env.as_contract(&s.contract.address, || {
        storage::set_employment(&s.env, &employer, &worker, &seeded);
    });

    s.contract.end_employment(&employer, &worker);
    assert!(
        !s.contract
            .get_employment(&employer, &worker)
            .unwrap()
            .active
    );

    s.env.ledger().set_sequence_number(200);
    s.contract
        .register_employment(&employer, &worker, &100_000_000, &48);

    let reactivated = s.contract.get_employment(&employer, &worker).unwrap();
    assert_eq!(
        reactivated,
        Employment {
            employer,
            worker,
            salary: 100_000_000,
            period_ledgers: 48,
            start_ledger: 10,
            last_deposit_ledger: 58,
            deposits: 2,
            on_time_deposits: 2,
            total_paid: 160_000_000,
            recent: vec![&s.env, 80_000_000, 80_000_000],
            active: true,
            accepted: false,
        }
    );
}

#[test]
fn register_employment_errors() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    assert_eq!(
        s.contract
            .try_register_employment(&employer, &employer, &10_000_000, &24),
        Err(Ok(Error::SameAddress))
    );
    assert_eq!(
        s.contract
            .try_register_employment(&employer, &worker, &0, &24),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract
            .try_register_employment(&employer, &worker, &-1, &24),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract
            .try_register_employment(&employer, &worker, &10_000_000, &0),
        Err(Ok(Error::InvalidPeriod))
    );

    s.contract
        .register_employment(&employer, &worker, &10_000_000, &24);
    assert_eq!(
        s.contract
            .try_register_employment(&employer, &worker, &20_000_000, &48),
        Err(Ok(Error::EmploymentExists))
    );
}

#[test]
fn end_employment_happy_path_and_auth() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    s.contract
        .register_employment(&employer, &worker, &10_000_000, &24);

    s.contract.end_employment(&employer, &worker);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, employer);

    let emp = s.contract.get_employment(&employer, &worker).unwrap();
    assert!(!emp.active);
}

#[test]
fn end_employment_errors_and_advance_states() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    assert_eq!(
        s.contract.try_end_employment(&employer, &worker),
        Err(Ok(Error::EmploymentNotFound))
    );

    s.contract
        .register_employment(&employer, &worker, &50_000_000, &24);

    // Active advance with outstanding > 0 blocks end_employment (ADR-007).
    s.env.as_contract(&s.contract.address, || {
        storage::set_advance(
            &s.env,
            &employer,
            &worker,
            &Advance {
                employer: employer.clone(),
                worker: worker.clone(),
                amount: 10_000_000,
                outstanding: 5_000_000,
                status: AdvanceStatus::Active,
                requested_ledger: 1,
                approved_ledger: 2,
            },
        );
    });
    assert_eq!(
        s.contract.try_end_employment(&employer, &worker),
        Err(Ok(Error::AdvanceAlreadyOpen))
    );

    // Requested (not yet disbursed) or zero-outstanding advance does not block end_employment.
    s.env.as_contract(&s.contract.address, || {
        storage::set_advance(
            &s.env,
            &employer,
            &worker,
            &Advance {
                employer: employer.clone(),
                worker: worker.clone(),
                amount: 10_000_000,
                outstanding: 0,
                status: AdvanceStatus::Requested,
                requested_ledger: 1,
                approved_ledger: 0,
            },
        );
    });
    s.contract.end_employment(&employer, &worker);
    assert!(
        !s.contract
            .get_employment(&employer, &worker)
            .unwrap()
            .active
    );
}

#[test]
fn ratio_default_update_bounds_auth_and_event() {
    let s = setup();
    let worker = Address::generate(&s.env);

    assert_eq!(s.contract.get_ratio(&worker), DEFAULT_RATIO_BPS);
    assert!(s.env.auths().is_empty());

    // Bounds: min - 1 and max + 1 fail.
    assert_eq!(
        s.contract
            .try_set_emergency_fund_ratio(&worker, &(MIN_RATIO_BPS - 1)),
        Err(Ok(Error::RatioOutOfBounds))
    );
    assert_eq!(
        s.contract
            .try_set_emergency_fund_ratio(&worker, &(MAX_RATIO_BPS + 1)),
        Err(Ok(Error::RatioOutOfBounds))
    );

    // Exact bounds succeed and require worker auth.
    s.contract.set_emergency_fund_ratio(&worker, &MIN_RATIO_BPS);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, worker);
    assert_eq!(s.contract.get_ratio(&worker), MIN_RATIO_BPS);

    s.contract.set_emergency_fund_ratio(&worker, &MAX_RATIO_BPS);
    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    assert_eq!(s.contract.get_ratio(&worker), MAX_RATIO_BPS);

    let expected = RatioUpdated {
        worker,
        ratio_bps: MAX_RATIO_BPS,
    };
    assert_eq!(events, [expected.to_xdr(&s.env, &s.contract.address)]);
}

#[test]
fn getters_require_no_auth() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    let _ = s.contract.get_employment(&employer, &worker);
    let _ = s.contract.get_employers(&worker);
    let _ = s.contract.get_ratio(&worker);
    assert!(s.env.auths().is_empty());
}

#[test]
fn accept_employment_requires_worker_auth_and_enables_payment() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.token_admin.mint(&employer, &100_000_000);
    s.contract
        .register_employment(&employer, &worker, &10_000_000, &24);

    assert_eq!(
        s.contract
            .try_deposit_salary(&employer, &worker, &10_000_000),
        Err(Ok(Error::EmploymentNotAccepted))
    );
    assert_eq!(
        s.contract
            .try_request_advance(&worker, &employer, &1_000_000),
        Err(Ok(Error::EmploymentNotAccepted))
    );

    s.contract.accept_employment(&worker, &employer);
    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, worker);
    let expected = EmploymentAccepted {
        worker: worker.clone(),
        employer: employer.clone(),
    };
    assert_eq!(events, [expected.to_xdr(&s.env, &s.contract.address)]);

    assert!(
        s.contract
            .get_employment(&employer, &worker)
            .unwrap()
            .accepted
    );
    assert!(s.contract.get_pending_employers(&worker).is_empty());
    assert_eq!(
        s.contract.get_employers(&worker),
        vec![&s.env, employer.clone()]
    );
    s.contract.deposit_salary(&employer, &worker, &10_000_000);

    // Accepting twice is not possible.
    assert_eq!(
        s.contract.try_accept_employment(&worker, &employer),
        Err(Ok(Error::NoPendingOffer))
    );
}

#[test]
fn decline_employment_closes_offer() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);

    assert_eq!(
        s.contract.try_decline_employment(&worker, &employer),
        Err(Ok(Error::NoPendingOffer))
    );

    s.contract
        .register_employment(&employer, &worker, &10_000_000, &24);
    s.contract.decline_employment(&worker, &employer);
    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    assert_eq!(s.env.auths()[0].0, worker);
    let expected = EmploymentDeclined {
        worker: worker.clone(),
        employer: employer.clone(),
    };
    assert_eq!(events, [expected.to_xdr(&s.env, &s.contract.address)]);

    let emp = s.contract.get_employment(&employer, &worker).unwrap();
    assert!(!emp.active && !emp.accepted);
    assert!(s.contract.get_pending_employers(&worker).is_empty());
    assert!(s.contract.get_employers(&worker).is_empty());
    assert_eq!(
        s.contract.try_accept_employment(&worker, &employer),
        Err(Ok(Error::NoPendingOffer))
    );
}

#[test]
fn employer_can_withdraw_a_pending_offer() {
    let s = setup();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    s.contract
        .register_employment(&employer, &worker, &10_000_000, &24);
    s.contract.end_employment(&employer, &worker);
    assert!(s.contract.get_pending_employers(&worker).is_empty());
    assert_eq!(
        s.contract.try_accept_employment(&worker, &employer),
        Err(Ok(Error::NoPendingOffer))
    );
}

#[test]
fn pending_offers_are_capped() {
    let s = setup();
    let worker = Address::generate(&s.env);
    for _ in 0..MAX_PENDING_OFFERS {
        let employer = Address::generate(&s.env);
        s.contract
            .register_employment(&employer, &worker, &10_000_000, &24);
    }
    let one_more = Address::generate(&s.env);
    assert_eq!(
        s.contract
            .try_register_employment(&one_more, &worker, &10_000_000, &24),
        Err(Ok(Error::TooManyPendingOffers))
    );

    // Declining one frees a slot.
    let first = s.contract.get_pending_employers(&worker).get(0).unwrap();
    s.contract.decline_employment(&worker, &first);
    s.contract
        .register_employment(&one_more, &worker, &10_000_000, &24);
}

#[test]
fn stranger_offers_do_not_touch_the_passport() {
    let s = setup();
    let worker = Address::generate(&s.env);
    let stranger = Address::generate(&s.env);
    s.contract.register_employment(&stranger, &worker, &1, &24);

    let profile = s.contract.get_credit_profile(&worker);
    assert_eq!(profile.total_deposits, 0);
    assert_eq!(profile.active_employers, 0);
}

#[test]
fn default_config_rejects_periods_shorter_than_a_day() {
    let s = setup_default();
    let employer = Address::generate(&s.env);
    let worker = Address::generate(&s.env);
    assert_eq!(
        s.contract.try_register_employment(
            &employer,
            &worker,
            &10_000_000,
            &(MIN_PERIOD_LEDGERS - 1)
        ),
        Err(Ok(Error::InvalidPeriod))
    );
    s.contract
        .register_employment(&employer, &worker, &10_000_000, &MIN_PERIOD_LEDGERS);
}
