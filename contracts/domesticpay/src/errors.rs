//! Contract errors (see docs/context/03-contract-spec.md).
use soroban_sdk::contracterror;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidAmount = 1,
    InvalidPeriod = 2,
    SameAddress = 3,
    EmploymentExists = 4,
    EmploymentNotFound = 5,
    EmploymentInactive = 6,
    RatioOutOfBounds = 7,
    AdvanceAlreadyOpen = 8, // a Requested or Active advance already exists for the pair
    NoPendingAdvance = 9,
    ExceedsCreditLimit = 10,
    InsufficientHistory = 11,
    InsufficientVault = 12,
    InvalidConfig = 13,
    EmploymentNotAccepted = 14, // the worker has not accepted the relationship yet
    TooManyPendingOffers = 15,
    NoPendingOffer = 16,
}
