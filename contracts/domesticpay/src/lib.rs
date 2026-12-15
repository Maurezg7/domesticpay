#![no_std]

mod errors;
mod events;
mod storage;
mod types;

pub use errors::Error;
pub use types::*;

use soroban_sdk::{contract, contractimpl};

#[contract]
pub struct DomesticPay;

#[contractimpl]
impl DomesticPay {}

#[cfg(test)]
mod test;
