extern crate std;

use super::*;
use soroban_sdk::{
    contract, contracterror, contractimpl, symbol_short,
    testutils::{Address as _, Ledger},
    vec, Env, String, U256,
};

const NOW: u64 = 1_800_000_000;

// Mock Reflector (SEP-40, 14 decimals, seconds).
#[contract]
pub struct MockSep40;

#[contractimpl]
impl MockSep40 {
    pub fn set(env: Env, price: i128, timestamp: u64) {
        env.storage()
            .instance()
            .set(&symbol_short!("p"), &Sep40Price { price, timestamp });
    }
    pub fn lastprice(env: Env, asset: Asset) -> Option<Sep40Price> {
        assert_eq!(asset, Asset::Other(Symbol::new(&env, "USDC")));
        env.storage().instance().get(&symbol_short!("p"))
    }
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum MockError {
    MissingFeed = 1000,
}

// Mock RedStone adapter (8 decimals, milliseconds).
#[contract]
pub struct MockRedStone;

#[contractimpl]
impl MockRedStone {
    pub fn set(env: Env, price: u128, timestamp: u64) {
        env.storage().instance().set(
            &symbol_short!("p"),
            &RedStonePrice {
                package_timestamp: timestamp * 1000,
                price: U256::from_u128(&env, price),
                write_timestamp: timestamp * 1000 + 10_000,
            },
        );
    }
    pub fn read_price_data_for_feed(env: Env, feed_id: String) -> Result<RedStonePrice, MockError> {
        assert_eq!(feed_id, String::from_str(&env, "USDC"));
        env.storage()
            .instance()
            .get(&symbol_short!("p"))
            .ok_or(MockError::MissingFeed)
    }
}

struct Setup {
    env: Env,
    guard: PriceGuardClient<'static>,
    reflector: MockSep40Client<'static>,
    redstone: MockRedStoneClient<'static>,
    reflector2: MockSep40Client<'static>,
}

/// Three sources: Reflector (15 min), RedStone (13 h), a second SEP-40 oracle (15 min).
fn setup() -> Setup {
    let env = Env::default();
    env.ledger().set_timestamp(NOW);
    let reflector = env.register(MockSep40, ());
    let redstone = env.register(MockRedStone, ());
    let reflector2 = env.register(MockSep40, ());
    let sources = vec![
        &env,
        Source {
            kind: OracleKind::Sep40,
            contract: reflector.clone(),
            decimals: 14,
            max_age: DEFAULT_MAX_AGE,
        },
        Source {
            kind: OracleKind::RedStone,
            contract: redstone.clone(),
            decimals: 8,
            max_age: 13 * 3600,
        },
        Source {
            kind: OracleKind::Sep40,
            contract: reflector2.clone(),
            decimals: 14,
            max_age: DEFAULT_MAX_AGE,
        },
    ];
    let admin = Address::generate(&env);
    let guard = env.register(
        PriceGuard,
        (
            admin,
            sources,
            2u32,
            DEFAULT_MAX_SPREAD_BPS,
            DEFAULT_MAX_DEPEG_BPS,
        ),
    );
    Setup {
        guard: PriceGuardClient::new(&env, &guard),
        reflector: MockSep40Client::new(&env, &reflector),
        redstone: MockRedStoneClient::new(&env, &redstone),
        reflector2: MockSep40Client::new(&env, &reflector2),
        env,
    }
}

fn usdc(env: &Env) -> String {
    String::from_str(env, "USDC")
}

#[test]
fn all_fresh_and_agreeing_passes_with_the_median() {
    let s = setup();
    s.reflector.set(&99_984_000_000_000, &(NOW - 60));
    s.redstone.set(&99_980_950, &(NOW - 6 * 3600)); // 12 h heartbeat: 6 h old is fresh for RedStone
    s.reflector2.set(&100_010_000_000_000, &(NOW - 120));
    let r = s.guard.check(&usdc(&s.env));
    assert_eq!(r.verdict, Verdict::Ok);
    assert_eq!(r.fresh_count, 3);
    // RedStone 0.99980950 at 8 decimals normalises to 14 decimals.
    assert_eq!(r.readings.get(1).unwrap().price, 99_980_950_000_000);
    assert_eq!(r.readings.get(1).unwrap().age, 6 * 3600);
    assert_eq!(r.median, 99_984_000_000_000);
    assert_eq!(s.guard.require_ok(&usdc(&s.env)), 99_984_000_000_000);
}

#[test]
fn a_stale_source_is_dropped_and_two_fresh_still_pass() {
    let s = setup();
    s.reflector.set(&99_990_000_000_000, &(NOW - 60));
    s.redstone.set(&99_980_000, &(NOW - 14 * 3600)); // past its 13 h max age
    s.reflector2.set(&100_000_000_000_000, &(NOW - 30));
    let r = s.guard.check(&usdc(&s.env));
    assert_eq!(r.verdict, Verdict::Ok);
    assert_eq!(r.fresh_count, 2);
    let stale = r.readings.get(1).unwrap();
    assert!(stale.available && !stale.fresh);
    assert_eq!(r.median, 99_995_000_000_000); // mean of the middle two
}

#[test]
fn only_one_fresh_source_pauses() {
    let s = setup();
    s.reflector.set(&100_000_000_000_000, &(NOW - 60));
    s.redstone.set(&100_000_000, &(NOW - 20 * 3600));
    s.reflector2.set(&100_000_000_000_000, &(NOW - 16 * 60)); // 16 min > 15 min
    let r = s.guard.check(&usdc(&s.env));
    assert_eq!(r.verdict, Verdict::TooFewFresh);
    assert_eq!(r.fresh_count, 1);
    assert_eq!(
        s.guard.try_require_ok(&usdc(&s.env)),
        Err(Ok(Error::GuardFailed.into()))
    );
}

#[test]
fn a_failing_or_empty_oracle_counts_as_unavailable() {
    let s = setup();
    // RedStone has no feed (its call returns an error); reflector2 has no price.
    s.reflector.set(&100_000_000_000_000, &(NOW - 60));
    let r = s.guard.check(&usdc(&s.env));
    assert_eq!(r.verdict, Verdict::TooFewFresh);
    assert!(!r.readings.get(1).unwrap().available);
    assert!(!r.readings.get(2).unwrap().available);
}

#[test]
fn disagreement_over_one_percent_pauses() {
    let s = setup();
    s.reflector.set(&100_000_000_000_000, &(NOW - 60));
    s.redstone.set(&98_500_000, &(NOW - 3600)); // 1.5% below the median
    s.reflector2.set(&100_010_000_000_000, &(NOW - 60));
    let r = s.guard.check(&usdc(&s.env));
    assert_eq!(r.verdict, Verdict::Disagree);
    assert_eq!(r.median, 100_000_000_000_000);
}

#[test]
fn exactly_one_percent_apart_still_agrees() {
    let s = setup();
    s.reflector.set(&100_000_000_000_000, &(NOW - 60));
    s.redstone.set(&99_000_000, &(NOW - 60));
    s.reflector2.set(&101_000_000_000_000, &(NOW - 60));
    assert_eq!(s.guard.check(&usdc(&s.env)).verdict, Verdict::Ok);
}

#[test]
fn off_peg_pauses_even_when_sources_agree() {
    let s = setup();
    s.reflector.set(&97_000_000_000_000, &(NOW - 60));
    s.redstone.set(&97_100_000, &(NOW - 600));
    s.reflector2.set(&97_050_000_000_000, &(NOW - 60));
    let r = s.guard.check(&usdc(&s.env));
    assert_eq!(r.verdict, Verdict::OffPeg);
    assert_eq!(r.median, 97_050_000_000_000);
}

#[test]
fn only_admin_can_change_the_config() {
    let s = setup();
    let cfg = s.guard.config();
    let one = vec![&s.env, cfg.sources.get(0).unwrap()];
    // No auth mocked: refused.
    assert!(s.guard.try_set_config(&one, &1, &100, &200).is_err());
    s.env.mock_all_auths();
    s.guard.set_config(&one, &1, &100, &200);
    assert_eq!(s.guard.config().min_fresh, 1);
    // min_fresh above the number of sources is invalid.
    assert_eq!(
        s.guard.try_set_config(&one, &2, &100, &200),
        Err(Ok(Error::InvalidConfig.into()))
    );
}

#[test]
fn invalid_asset_is_refused() {
    let s = setup();
    assert_eq!(
        s.guard.try_check(&String::from_str(&s.env, "US DC")),
        Err(Ok(Error::InvalidAsset.into()))
    );
}

#[test]
fn normalise_and_median() {
    let env = Env::default();
    assert_eq!(normalise(99_980_950, 8), Some(99_980_950_000_000));
    assert_eq!(normalise(1_000_000_000_000_000_000, 18), Some(PEG));
    assert_eq!(normalise(0, 8), None);
    assert_eq!(normalise(-5, 14), None);
    assert_eq!(median(&vec![&env, 3, 1, 2]), 2);
    assert_eq!(median(&vec![&env, 4, 1, 3, 2]), 2);
    assert_eq!(median(&Vec::new(&env)), 0);
}
