#![no_std]

use soroban_sdk::{contract, contractimpl};

#[contract]
pub struct DomesticPay;

#[contractimpl]
impl DomesticPay {}

#[cfg(test)]
mod test;
