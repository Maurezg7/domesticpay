use crate::DomesticPay;
use soroban_sdk::Env;

#[test]
fn smoke_registers_contract() {
    let env = Env::default();
    let _contract_id = env.register(DomesticPay, ());
}
