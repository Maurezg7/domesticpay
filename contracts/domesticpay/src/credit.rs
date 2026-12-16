//! Pure credit math: advance limit and credit score (docs/context/04-credit-model.md).
//! No storage access, so the formulas can be table-tested in isolation.

use soroban_sdk::Vec;

use crate::types::{
    Advance, AdvanceStatus, Employment, BPS_DENOM, RECENT_WINDOW, SCORE_FULL_TENURE_LEDGERS,
};

/// Score model version exposed in `CreditProfile` (bump when the formula changes).
pub const MODEL_VERSION: u32 = 2;

// Advance limit factors by number of deposits (bps).
const FACTOR_TWO_DEPOSITS_BPS: u32 = 2_500;
const FACTOR_THREE_TO_FIVE_DEPOSITS_BPS: u32 = 4_000;
const FACTOR_SIX_PLUS_DEPOSITS_BPS: u32 = 5_000;
/// Below this punctuality the limit factor is halved.
const MIN_FULL_FACTOR_PUNCTUALITY_BPS: u32 = 8_000;

// Score weights (sum = 1_000) and neutral repayment value.
const PUNCTUALITY_WEIGHT: u64 = 40;
const TENURE_WEIGHT: u64 = 25;
const REPAYMENT_WEIGHT: u64 = 25;
const SAVINGS_WEIGHT: u64 = 10;
const NEUTRAL_REPAYMENT_BPS: u32 = 6_000;
const WEIGHTED_SCORE_DENOM: u64 = 1_000;

// Tier thresholds (score) and minimum payments for a non-"NEW" tier.
const TIER_A_MIN_SCORE: u32 = 800;
const TIER_B_MIN_SCORE: u32 = 650;
const TIER_C_MIN_SCORE: u32 = 500;
const TIER_NEW_MAX_DEPOSITS: u32 = 2;

/// Score tier. Mapped to a `Symbol` by the contract (`NEW`, `A`, `B`, `C`, `D`).
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Tier {
    New,
    A,
    B,
    C,
    D,
}

impl Tier {
    pub fn as_str(self) -> &'static str {
        match self {
            Tier::New => "NEW",
            Tier::A => "A",
            Tier::B => "B",
            Tier::C => "C",
            Tier::D => "D",
        }
    }
}

/// Worker aggregates across all employers (pure input for the score).
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ScoreInput {
    pub tenure_ledgers: u32, // ledgers since the first counted payment
    pub total_deposits: u32,
    pub on_time_deposits: u32,
    pub total_gross: i128,
    pub advances_taken: u32,
    pub advances_repaid: u32,
    pub vault_balance: i128,
}

/// Score plus the components exposed in `CreditProfile`.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct ScoreResult {
    pub score: u32,
    pub tier: Tier,
    pub punctuality_bps: u32,
    pub tenure_bps: u32,
    pub repayment_bps: u32,
    pub savings_bps: u32,
    pub avg_income: i128,
}

/// Integer average of the last `RECENT_WINDOW` gross amounts (0 when empty).
fn avg_recent(recent: &Vec<i128>) -> i128 {
    let len = recent.len();
    if len == 0 {
        return 0;
    }
    let start = len.saturating_sub(RECENT_WINDOW);
    let mut sum: i128 = 0;
    let mut count: u32 = 0;
    for amount in recent.iter().skip(start as usize) {
        sum = sum.saturating_add(amount);
        count += 1;
    }
    sum / count as i128
}

/// Limit factor (bps) by number of deposits: 25% / 40% / 50%.
fn limit_factor_bps(deposits: u32) -> u32 {
    match deposits {
        0 | 1 => 0, // unreachable: the limit requires >= 2 deposits
        2 => FACTOR_TWO_DEPOSITS_BPS,
        3..=5 => FACTOR_THREE_TO_FIVE_DEPOSITS_BPS,
        _ => FACTOR_SIX_PLUS_DEPOSITS_BPS,
    }
}

/// `on_time_deposits * 10_000 / total_deposits` (0 when there are no payments).
pub fn punctuality_bps(on_time_deposits: u32, total_deposits: u32) -> u32 {
    if total_deposits == 0 {
        return 0;
    }
    (on_time_deposits as u64 * BPS_DENOM as u64 / total_deposits as u64) as u32
}

/// `min(tenure_ledgers, 180 days) * 10_000 / 180 days`: time cannot be faked by paying faster.
pub fn tenure_bps(tenure_ledgers: u32) -> u32 {
    let counted = tenure_ledgers.min(SCORE_FULL_TENURE_LEDGERS) as u64;
    (counted * BPS_DENOM as u64 / SCORE_FULL_TENURE_LEDGERS as u64) as u32
}

/// `advances_taken == 0 ? 6_000 : advances_repaid * 10_000 / advances_taken`.
pub fn repayment_bps(advances_taken: u32, advances_repaid: u32) -> u32 {
    if advances_taken == 0 {
        return NEUTRAL_REPAYMENT_BPS;
    }
    (advances_repaid as u64 * BPS_DENOM as u64 / advances_taken as u64) as u32
}

/// `min(vault_balance * 10_000 / avg_income, 10_000)` (0 when `avg_income == 0`).
pub fn savings_bps(vault_balance: i128, avg_income: i128) -> u32 {
    if avg_income <= 0 {
        return 0;
    }
    let raw = vault_balance.saturating_mul(BPS_DENOM) / avg_income;
    raw.clamp(0, BPS_DENOM) as u32
}

/// `total_gross / total_deposits` (0 when there are no payments).
pub fn avg_income(total_gross: i128, total_deposits: u32) -> i128 {
    if total_deposits == 0 {
        0
    } else {
        total_gross / total_deposits as i128
    }
}

/// Tier from the score, `NEW` below 2 payments.
pub fn tier(total_deposits: u32, score: u32) -> Tier {
    if total_deposits < TIER_NEW_MAX_DEPOSITS {
        Tier::New
    } else if score >= TIER_A_MIN_SCORE {
        Tier::A
    } else if score >= TIER_B_MIN_SCORE {
        Tier::B
    } else if score >= TIER_C_MIN_SCORE {
        Tier::C
    } else {
        Tier::D
    }
}

/// Advance limit for one employment relationship (0 when there is no history).
pub fn advance_limit(employment: Option<&Employment>, advance: Option<&Advance>) -> i128 {
    let emp = match employment {
        Some(emp) => emp,
        None => return 0,
    };
    if !emp.active || !emp.accepted || emp.deposits < 2 {
        return 0;
    }

    let avg = avg_recent(&emp.recent);
    let mut factor = limit_factor_bps(emp.deposits);
    if punctuality_bps(emp.on_time_deposits, emp.deposits) < MIN_FULL_FACTOR_PUNCTUALITY_BPS {
        factor /= 2;
    }

    let outstanding = match advance {
        Some(adv) if adv.status == AdvanceStatus::Active => adv.outstanding,
        _ => 0,
    };

    let limit = (avg.saturating_mul(factor as i128) / BPS_DENOM).saturating_sub(outstanding);
    limit.max(0)
}

/// Full score for the worker, aggregating every employment relationship.
pub fn evaluate(input: &ScoreInput) -> ScoreResult {
    let punctuality = punctuality_bps(input.on_time_deposits, input.total_deposits);
    let tenure = tenure_bps(input.tenure_ledgers);
    let repayment = repayment_bps(input.advances_taken, input.advances_repaid);
    let avg = avg_income(input.total_gross, input.total_deposits);
    let savings = savings_bps(input.vault_balance, avg);

    let weighted = punctuality as u64 * PUNCTUALITY_WEIGHT
        + tenure as u64 * TENURE_WEIGHT
        + repayment as u64 * REPAYMENT_WEIGHT
        + savings as u64 * SAVINGS_WEIGHT;
    let score = (weighted / WEIGHTED_SCORE_DENOM) as u32;

    ScoreResult {
        score,
        tier: tier(input.total_deposits, score),
        punctuality_bps: punctuality,
        tenure_bps: tenure,
        repayment_bps: repayment,
        savings_bps: savings,
        avg_income: avg,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::types::{AdvanceStatus, DAY_LEDGERS};
    use soroban_sdk::{testutils::Address as _, Address, Env};

    /// 1 USDC with 7 decimals.
    const USDC: i128 = 10_000_000;
    /// Reference salary from the document: 300 USDC.
    const SALARY: i128 = 300 * USDC;

    fn employment(
        env: &Env,
        deposits: u32,
        on_time_deposits: u32,
        recent: &[i128],
        active: bool,
    ) -> Employment {
        let mut recent_vec = Vec::new(env);
        for amount in recent {
            recent_vec.push_back(*amount);
        }
        Employment {
            employer: Address::generate(env),
            worker: Address::generate(env),
            salary: SALARY,
            period_ledgers: 17_280,
            start_ledger: 1,
            last_deposit_ledger: 17_280,
            deposits,
            on_time_deposits,
            total_paid: recent.iter().sum(),
            recent: recent_vec,
            active,
            accepted: true,
        }
    }

    fn active_advance(env: &Env, outstanding: i128, status: AdvanceStatus) -> Advance {
        Advance {
            employer: Address::generate(env),
            worker: Address::generate(env),
            amount: outstanding,
            outstanding,
            status,
            requested_ledger: 1,
            approved_ledger: 2,
        }
    }

    fn input(
        total_deposits: u32,
        on_time_deposits: u32,
        total_gross: i128,
        advances_taken: u32,
        advances_repaid: u32,
        vault_balance: i128,
    ) -> ScoreInput {
        ScoreInput {
            // Table cases assume biweekly pay: tenure = 15 days per payment.
            tenure_ledgers: total_deposits * 15 * DAY_LEDGERS,
            total_deposits,
            on_time_deposits,
            total_gross,
            advances_taken,
            advances_repaid,
            vault_balance,
        }
    }

    // ---- Table tests from docs/context/04-credit-model.md, section 3 ----

    /// Caso A — 2 pagos puntuales, sin adelantos, vault = 60 USDC.
    #[test]
    fn table_case_a() {
        let env = Env::default();
        let emp = employment(&env, 2, 2, &[SALARY, SALARY], true);
        assert_eq!(advance_limit(Some(&emp), None), 75 * USDC);

        let result = evaluate(&input(2, 2, 600 * USDC, 0, 0, 60 * USDC));
        assert_eq!(result.punctuality_bps, 10_000);
        assert_eq!(result.tenure_bps, 1_666);
        assert_eq!(result.repayment_bps, 6_000);
        assert_eq!(result.savings_bps, 2_000);
        assert_eq!(result.avg_income, SALARY);
        assert_eq!(result.score, 611);
        assert_eq!(result.tier, Tier::C);
    }

    /// Caso B — 6 pagos puntuales, 1 adelanto pedido y repagado, vault = 180 USDC.
    #[test]
    fn table_case_b() {
        let env = Env::default();
        let recent = [SALARY; 3];
        let emp = employment(&env, 6, 6, &recent, true);
        assert_eq!(advance_limit(Some(&emp), None), 150 * USDC);

        let result = evaluate(&input(6, 6, 1_800 * USDC, 1, 1, 180 * USDC));
        assert_eq!(result.punctuality_bps, 10_000);
        assert_eq!(result.tenure_bps, 5_000);
        assert_eq!(result.repayment_bps, 10_000);
        assert_eq!(result.savings_bps, 6_000);
        assert_eq!(result.score, 835);
        assert_eq!(result.tier, Tier::A);
    }

    /// Caso C — 4 pagos, 2 tarde, vault = 120 USDC.
    #[test]
    fn table_case_c() {
        let env = Env::default();
        let recent = [SALARY; 3];
        let emp = employment(&env, 4, 2, &recent, true);
        assert_eq!(advance_limit(Some(&emp), None), 60 * USDC);

        let result = evaluate(&input(4, 2, 1_200 * USDC, 0, 0, 120 * USDC));
        assert_eq!(result.punctuality_bps, 5_000);
        assert_eq!(result.tenure_bps, 3_333);
        assert_eq!(result.repayment_bps, 6_000);
        assert_eq!(result.savings_bps, 4_000);
        assert_eq!(result.score, 473);
        assert_eq!(result.tier, Tier::D);
    }

    // ---- Advance limit edge cases ----

    #[test]
    fn limit_is_zero_without_employment() {
        assert_eq!(advance_limit(None, None), 0);
    }

    #[test]
    fn limit_is_zero_for_inactive_employment() {
        let env = Env::default();
        let emp = employment(&env, 6, 6, &[SALARY; 3], false);
        assert_eq!(advance_limit(Some(&emp), None), 0);
    }

    #[test]
    fn limit_is_zero_below_two_deposits() {
        let env = Env::default();
        let one = employment(&env, 1, 1, &[SALARY], true);
        assert_eq!(advance_limit(Some(&one), None), 0);
        let none = employment(&env, 0, 0, &[], true);
        assert_eq!(advance_limit(Some(&none), None), 0);
    }

    /// (deposits, on_time, expected factor) table.
    #[test]
    fn limit_factor_table() {
        let cases: [(u32, u32, i128); 5] = [
            (2, 2, 75 * USDC),  // 25%
            (3, 3, 120 * USDC), // 40%
            (5, 5, 120 * USDC), // 40%
            (6, 6, 150 * USDC), // 50%
            (12, 12, 150 * USDC),
        ];
        for (deposits, on_time, expected) in cases {
            let env = Env::default();
            let emp = employment(&env, deposits, on_time, &[SALARY; 3], true);
            assert_eq!(
                advance_limit(Some(&emp), None),
                expected,
                "deposits={deposits}"
            );
        }
    }

    #[test]
    fn limit_factor_is_halved_below_8000_punctuality() {
        let env = Env::default();
        // 3 deposits, 2 on time -> 6_666 bps < 8_000 -> 4_000 / 2 = 2_000.
        let late = employment(&env, 3, 2, &[SALARY; 3], true);
        assert_eq!(advance_limit(Some(&late), None), 60 * USDC);
        // 5 deposits, 4 on time -> exactly 8_000 bps -> no penalty.
        let on_edge = employment(&env, 5, 4, &[SALARY; 3], true);
        assert_eq!(advance_limit(Some(&on_edge), None), 120 * USDC);
    }

    #[test]
    fn limit_subtracts_only_active_outstanding() {
        let env = Env::default();
        let emp = employment(&env, 6, 6, &[SALARY; 3], true);

        let active = active_advance(&env, 50 * USDC, AdvanceStatus::Active);
        assert_eq!(advance_limit(Some(&emp), Some(&active)), 100 * USDC);

        let repaid = active_advance(&env, 50 * USDC, AdvanceStatus::Repaid);
        assert_eq!(advance_limit(Some(&emp), Some(&repaid)), 150 * USDC);

        let requested = active_advance(&env, 50 * USDC, AdvanceStatus::Requested);
        assert_eq!(advance_limit(Some(&emp), Some(&requested)), 150 * USDC);
    }

    #[test]
    fn limit_never_goes_negative() {
        let env = Env::default();
        let emp = employment(&env, 6, 6, &[SALARY; 3], true);
        let active = active_advance(&env, 500 * USDC, AdvanceStatus::Active);
        assert_eq!(advance_limit(Some(&emp), Some(&active)), 0);
    }

    #[test]
    fn limit_averages_the_last_three_payments() {
        let env = Env::default();
        // Older 100 USDC payments are ignored; the window is the last 3.
        let emp = employment(&env, 6, 6, &[100 * USDC, SALARY, SALARY, SALARY], true);
        assert_eq!(advance_limit(Some(&emp), None), 150 * USDC);
    }

    // ---- Score and tier edge cases ----

    #[test]
    fn score_components_have_neutral_and_zero_defaults() {
        assert_eq!(punctuality_bps(0, 0), 0);
        assert_eq!(tenure_bps(0), 0);
        assert_eq!(repayment_bps(0, 0), 6_000);
        assert_eq!(savings_bps(100 * USDC, 0), 0);
        assert_eq!(avg_income(0, 0), 0);
    }

    #[test]
    fn tenure_is_time_based_and_capped_at_180_days() {
        assert_eq!(tenure_bps(180 * DAY_LEDGERS), 10_000);
        assert_eq!(tenure_bps(u32::MAX), 10_000);
        assert_eq!(tenure_bps(90 * DAY_LEDGERS), 5_000);
        assert_eq!(tenure_bps(DAY_LEDGERS), 55);
    }

    #[test]
    fn many_payments_in_little_time_do_not_add_tenure() {
        // 50 punctual payments squeezed into one day: tenure stays near zero.
        let mut fast = input(50, 50, 50 * SALARY, 0, 0, 0);
        fast.tenure_ledgers = DAY_LEDGERS;
        assert_eq!(evaluate(&fast).tenure_bps, 55);
    }

    #[test]
    fn pending_offer_has_no_advance_limit() {
        let env = Env::default();
        let mut emp = employment(&env, 6, 6, &[SALARY; 3], true);
        emp.accepted = false;
        assert_eq!(advance_limit(Some(&emp), None), 0);
    }

    #[test]
    fn repayment_tracks_repaid_advances() {
        assert_eq!(repayment_bps(0, 0), 6_000);
        assert_eq!(repayment_bps(1, 0), 0);
        assert_eq!(repayment_bps(2, 1), 5_000);
        assert_eq!(repayment_bps(3, 3), 10_000);
    }

    #[test]
    fn savings_is_capped_at_10000_bps() {
        assert_eq!(savings_bps(2 * SALARY, SALARY), 10_000);
        assert_eq!(savings_bps(SALARY, 2 * SALARY), 5_000);
    }

    /// (deposits, score, expected tier) table.
    #[test]
    fn tier_table() {
        let cases: [(u32, u32, Tier); 8] = [
            (0, 0, Tier::New),
            (1, 999, Tier::New), // below 2 payments always NEW
            (2, 800, Tier::A),
            (2, 799, Tier::B),
            (2, 650, Tier::B),
            (2, 649, Tier::C),
            (2, 500, Tier::C),
            (2, 499, Tier::D),
        ];
        for (deposits, score, expected) in cases {
            assert_eq!(tier(deposits, score), expected, "score={score}");
        }
    }

    #[test]
    fn perfect_history_reaches_1000_and_tier_a() {
        let result = evaluate(&input(12, 12, 12 * SALARY, 2, 2, 2 * SALARY));
        assert_eq!(result.score, 1_000);
        assert_eq!(result.tier, Tier::A);
    }

    #[test]
    fn score_keeps_neutral_repayment_without_payments() {
        let result = evaluate(&input(0, 0, 0, 0, 0, 0));
        // P=0, T=0, R=6_000 (neutral), S=0 -> 150_000 / 1_000 = 150.
        assert_eq!(result.score, 150);
        assert_eq!(result.tier, Tier::New);
    }

    #[test]
    fn tier_symbols_match_the_spec() {
        assert_eq!(Tier::New.as_str(), "NEW");
        assert_eq!(Tier::A.as_str(), "A");
        assert_eq!(Tier::B.as_str(), "B");
        assert_eq!(Tier::C.as_str(), "C");
        assert_eq!(Tier::D.as_str(), "D");
    }

    #[test]
    fn extreme_amounts_saturate_instead_of_overflowing() {
        let env = Env::default();
        assert_eq!(savings_bps(i128::MAX, 1), 10_000);
        assert_eq!(savings_bps(i128::MIN, 1), 0);

        let mut recent = Vec::new(&env);
        for _ in 0..3 {
            recent.push_back(i128::MAX);
        }
        let mut emp = employment(&env, 6, 6, &[], true);
        emp.recent = recent;
        assert!(advance_limit(Some(&emp), None) > 0);

        let huge_outstanding = active_advance(&env, i128::MAX, AdvanceStatus::Active);
        assert_eq!(advance_limit(Some(&emp), Some(&huge_outstanding)), 0);
    }
}
