use super::{register_accepted, setup};
use crate::{events::EmergencyWithdrawn, Error};
use soroban_sdk::{
    testutils::{Address as _, Events as _},
    Address, Event as _,
};

fn seed_vault(s: &super::Setup<'_>, worker: &Address, amount: i128) {
    let employer = Address::generate(&s.env);
    s.token_admin.mint(&employer, &(amount * 10));
    register_accepted(s, &employer, worker, &(amount * 10), &1_000);
    let record = s.contract.deposit_salary(&employer, worker, &(amount * 10));
    assert_eq!(record.emergency, amount);
}

#[test]
fn withdraw_emergency_partial_and_full_updates_vault_balance_and_event() {
    let s = setup();
    let worker = Address::generate(&s.env);
    seed_vault(&s, &worker, 10_000_000);

    let remaining = s.contract.withdraw_emergency(&worker, &4_000_000);
    let events = s.env.events().all().filter_by_contract(&s.contract.address);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, worker);

    assert_eq!(remaining, 6_000_000);
    assert_eq!(s.contract.get_vault_balance(&worker), 6_000_000);
    assert_eq!(s.token.balance(&worker), 94_000_000);
    assert_eq!(s.token.balance(&s.contract.address), 6_000_000);

    let expected = EmergencyWithdrawn {
        worker: worker.clone(),
        amount: 4_000_000,
        remaining: 6_000_000,
    };
    assert_eq!(
        events.events().last(),
        Some(&expected.to_xdr(&s.env, &s.contract.address))
    );

    // Withdraw the rest.
    let remaining = s.contract.withdraw_emergency(&worker, &6_000_000);
    assert_eq!(remaining, 0);
    assert_eq!(s.contract.get_vault_balance(&worker), 0);
    assert_eq!(s.token.balance(&worker), 100_000_000);
    assert_eq!(s.token.balance(&s.contract.address), 0);
}

#[test]
fn withdraw_emergency_validates_amount_and_vault() {
    let s = setup();
    let worker = Address::generate(&s.env);

    // No vault yet: any positive amount exceeds it.
    assert_eq!(
        s.contract.try_withdraw_emergency(&worker, &1),
        Err(Ok(Error::InsufficientVault))
    );

    seed_vault(&s, &worker, 10_000_000);

    assert_eq!(
        s.contract.try_withdraw_emergency(&worker, &0),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract.try_withdraw_emergency(&worker, &-1),
        Err(Ok(Error::InvalidAmount))
    );
    assert_eq!(
        s.contract
            .try_withdraw_emergency(&worker, &(10_000_000 + 1)),
        Err(Ok(Error::InsufficientVault))
    );
}
