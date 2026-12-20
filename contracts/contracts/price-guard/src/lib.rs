#![no_std]
//! Multi-oracle price guard for a USD stablecoin (USDC on testnet).
//!
//! `check(asset)` reads every configured oracle (Reflector SEP-40 and the RedStone multi-feed adapter), drops
//! readings older than that source's `max_age`, and needs at least `min_fresh` fresh readings. It takes their
//! median and fails when any fresh reading is more than `max_spread_bps` from the median (the oracles disagree)
//! or the median is more than `max_depeg_bps` from 1.00 (the stablecoin is off its peg).
//!
//! Integer math only: every price is normalised to `PRICE_DECIMALS` (14) decimals as an i128.
//! `max_age` is per source because the testnet feeds push at very different rates (Reflector every 5 minutes,
//! RedStone's USDC feed every 12 hours); see docs/SPIKES.md "09 Price guard".

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    Env, String, Symbol, Vec,
};

/// Decimals of every normalised price in a `GuardResult`.
pub const PRICE_DECIMALS: u32 = 14;
/// 1.00 at `PRICE_DECIMALS`.
pub const PEG: i128 = 100_000_000_000_000;
const BPS: i128 = 10_000;
/// Defaults suggested by the design (the constructor takes explicit values).
pub const DEFAULT_MAX_AGE: u64 = 15 * 60;
pub const DEFAULT_MAX_SPREAD_BPS: u32 = 100;
pub const DEFAULT_MAX_DEPEG_BPS: u32 = 200;

/// Oracle interfaces we call. Only the fields we read are declared; XDR maps match by field name.
mod oracles {
    use soroban_sdk::{contractclient, contracttype, Address, Env, String, Symbol, U256};

    /// SEP-40 asset (Reflector).
    #[contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub enum Asset {
        Stellar(Address),
        Other(Symbol),
    }

    /// SEP-40 `PriceData`: price at the oracle's decimals, timestamp in seconds.
    #[contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub struct Sep40Price {
        pub price: i128,
        pub timestamp: u64,
    }

    /// RedStone adapter `PriceData`: price at 8 decimals, timestamps in milliseconds.
    #[contracttype]
    #[derive(Clone, Debug, Eq, PartialEq)]
    pub struct RedStonePrice {
        pub package_timestamp: u64,
        pub price: U256,
        pub write_timestamp: u64,
    }

    #[allow(dead_code)]
    #[contractclient(name = "Sep40Client")]
    pub trait Sep40 {
        fn lastprice(env: Env, asset: Asset) -> Option<Sep40Price>;
    }

    #[allow(dead_code)]
    #[contractclient(name = "RedStoneClient")]
    pub trait RedStone {
        fn read_price_data_for_feed(
            env: Env,
            feed_id: String,
        ) -> Result<RedStonePrice, soroban_sdk::Error>;
    }
}

pub use oracles::{Asset, RedStonePrice, Sep40Price};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    InvalidConfig = 1,
    /// `require_ok` only: the guard did not return `Verdict::Ok`.
    GuardFailed = 2,
    InvalidAsset = 3,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum OracleKind {
    /// SEP-40 `lastprice(Asset::Other(asset))`, e.g. Reflector.
    Sep40,
    /// RedStone adapter `read_price_data_for_feed(asset)`; `package_timestamp` is the data time.
    RedStone,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Source {
    pub kind: OracleKind,
    pub contract: Address,
    /// Decimals of the oracle's raw price.
    pub decimals: u32,
    /// Readings older than this many seconds are not fresh.
    pub max_age: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    pub sources: Vec<Source>,
    pub min_fresh: u32,
    pub max_spread_bps: u32,
    pub max_depeg_bps: u32,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Verdict {
    Ok,
    /// Fewer than `min_fresh` fresh readings: pause.
    TooFewFresh,
    /// A fresh reading is more than `max_spread_bps` from the median.
    Disagree,
    /// The median is more than `max_depeg_bps` from 1.00.
    OffPeg,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Reading {
    pub kind: OracleKind,
    pub contract: Address,
    /// False when the oracle call failed or returned no usable price.
    pub available: bool,
    /// Normalised to `PRICE_DECIMALS`; 0 when not available.
    pub price: i128,
    /// Data time in seconds; 0 when not available.
    pub timestamp: u64,
    pub age: u64,
    pub max_age: u64,
    pub fresh: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GuardResult {
    pub verdict: Verdict,
    pub readings: Vec<Reading>,
    pub fresh_count: u32,
    /// Median of the fresh readings at `PRICE_DECIMALS`; 0 when there are none.
    pub median: i128,
    pub decimals: u32,
    pub checked_at: u64,
    pub max_spread_bps: u32,
    pub max_depeg_bps: u32,
}

#[contracttype]
enum Key {
    Config,
}

#[contractevent]
pub struct ConfigSet {
    pub sources: u32,
}

#[contract]
pub struct PriceGuard;

#[contractimpl]
impl PriceGuard {
    pub fn __constructor(
        env: Env,
        admin: Address,
        sources: Vec<Source>,
        min_fresh: u32,
        max_spread_bps: u32,
        max_depeg_bps: u32,
    ) {
        save(
            &env,
            Config {
                admin,
                sources,
                min_fresh,
                max_spread_bps,
                max_depeg_bps,
            },
        );
    }

    /// Replace the configuration (admin only).
    pub fn set_config(
        env: Env,
        sources: Vec<Source>,
        min_fresh: u32,
        max_spread_bps: u32,
        max_depeg_bps: u32,
    ) {
        let admin = config(&env).admin;
        admin.require_auth();
        save(
            &env,
            Config {
                admin,
                sources,
                min_fresh,
                max_spread_bps,
                max_depeg_bps,
            },
        );
    }

    pub fn config(env: Env) -> Config {
        config(&env)
    }

    /// Read every oracle and judge the price of `asset` (e.g. "USDC"). Read-only; anyone may call it.
    pub fn check(env: Env, asset: String) -> GuardResult {
        let cfg = config(&env);
        let symbol = to_symbol(&env, &asset);
        let now = env.ledger().timestamp();
        let mut readings = Vec::new(&env);
        let mut fresh: Vec<i128> = Vec::new(&env);
        for s in cfg.sources.iter() {
            let raw = match s.kind {
                OracleKind::Sep40 => read_sep40(&env, &s.contract, &symbol),
                OracleKind::RedStone => read_redstone(&env, &s.contract, &asset),
            };
            let reading = match raw.and_then(|(p, ts)| normalise(p, s.decimals).map(|p| (p, ts))) {
                Some((price, timestamp)) => {
                    let age = now.saturating_sub(timestamp);
                    let is_fresh = age <= s.max_age;
                    if is_fresh {
                        fresh.push_back(price);
                    }
                    Reading {
                        kind: s.kind,
                        contract: s.contract.clone(),
                        available: true,
                        price,
                        timestamp,
                        age,
                        max_age: s.max_age,
                        fresh: is_fresh,
                    }
                }
                None => Reading {
                    kind: s.kind,
                    contract: s.contract.clone(),
                    available: false,
                    price: 0,
                    timestamp: 0,
                    age: 0,
                    max_age: s.max_age,
                    fresh: false,
                },
            };
            readings.push_back(reading);
        }
        let (verdict, median) = judge(&cfg, &fresh);
        GuardResult {
            verdict,
            readings,
            fresh_count: fresh.len(),
            median,
            decimals: PRICE_DECIMALS,
            checked_at: now,
            max_spread_bps: cfg.max_spread_bps,
            max_depeg_bps: cfg.max_depeg_bps,
        }
    }

    /// For other contracts: the median when the guard passes, else `GuardFailed`.
    pub fn require_ok(env: Env, asset: String) -> i128 {
        let r = Self::check(env.clone(), asset);
        if r.verdict != Verdict::Ok {
            panic_with_error!(&env, Error::GuardFailed);
        }
        r.median
    }
}

fn config(env: &Env) -> Config {
    env.storage()
        .instance()
        .get(&Key::Config)
        .unwrap_or_else(|| panic_with_error!(env, Error::InvalidConfig))
}

fn save(env: &Env, cfg: Config) {
    let valid = !cfg.sources.is_empty()
        && cfg.min_fresh >= 1
        && cfg.min_fresh <= cfg.sources.len()
        && cfg.max_spread_bps > 0
        && cfg.max_depeg_bps > 0
        && cfg.max_spread_bps < BPS as u32
        && cfg.max_depeg_bps < BPS as u32
        && cfg
            .sources
            .iter()
            .all(|s| s.decimals <= 30 && s.max_age > 0);
    if !valid {
        panic_with_error!(env, Error::InvalidConfig);
    }
    ConfigSet {
        sources: cfg.sources.len(),
    }
    .publish(env);
    env.storage().instance().set(&Key::Config, &cfg);
}

/// `String` to `Symbol` for the SEP-40 asset (at most 32 characters, `[a-zA-Z0-9_]`).
fn to_symbol(env: &Env, asset: &String) -> Symbol {
    let len = asset.len() as usize;
    if len == 0 || len > 32 {
        panic_with_error!(env, Error::InvalidAsset);
    }
    let mut buf = [0u8; 32];
    asset.copy_into_slice(&mut buf[..len]);
    if !buf[..len]
        .iter()
        .all(|c| c.is_ascii_alphanumeric() || *c == b'_')
    {
        panic_with_error!(env, Error::InvalidAsset);
    }
    // Checked above: ASCII only.
    Symbol::new(env, core::str::from_utf8(&buf[..len]).unwrap_or_default())
}

/// (raw price, timestamp in seconds); None when the call fails or there is no price.
fn read_sep40(env: &Env, contract: &Address, asset: &Symbol) -> Option<(i128, u64)> {
    let client = oracles::Sep40Client::new(env, contract);
    match client.try_lastprice(&Asset::Other(asset.clone())) {
        Ok(Ok(Some(p))) => Some((p.price, p.timestamp)),
        _ => None,
    }
}

fn read_redstone(env: &Env, contract: &Address, feed: &String) -> Option<(i128, u64)> {
    let client = oracles::RedStoneClient::new(env, contract);
    match client.try_read_price_data_for_feed(feed) {
        Ok(Ok(p)) => {
            let price = i128::try_from(p.price.to_u128()?).ok()?;
            Some((price, p.package_timestamp / 1000))
        }
        _ => None,
    }
}

/// Raw price at `decimals` to `PRICE_DECIMALS`. None for a non-positive price or overflow.
pub fn normalise(price: i128, decimals: u32) -> Option<i128> {
    if price <= 0 {
        return None;
    }
    if decimals <= PRICE_DECIMALS {
        price.checked_mul(10i128.checked_pow(PRICE_DECIMALS - decimals)?)
    } else {
        Some(price / 10i128.checked_pow(decimals - PRICE_DECIMALS)?)
    }
}

/// Median of `values` (average of the middle two, rounded down, for an even count). Empty gives 0.
pub fn median(values: &Vec<i128>) -> i128 {
    let n = values.len();
    if n == 0 {
        return 0;
    }
    // Insertion sort into a fixed array: there are only a handful of oracles.
    let mut sorted = [0i128; 16];
    let n = (n as usize).min(16);
    for i in 0..n {
        let v = values.get_unchecked(i as u32);
        let mut j = i;
        while j > 0 && sorted[j - 1] > v {
            sorted[j] = sorted[j - 1];
            j -= 1;
        }
        sorted[j] = v;
    }
    if n % 2 == 1 {
        sorted[n / 2]
    } else {
        (sorted[n / 2 - 1] + sorted[n / 2]) / 2
    }
}

/// True when |a - b| is more than `bps` basis points of `b`.
fn beyond(a: i128, b: i128, bps: u32) -> bool {
    (a - b).abs() * BPS > b * bps as i128
}

fn judge(cfg: &Config, fresh: &Vec<i128>) -> (Verdict, i128) {
    if fresh.len() < cfg.min_fresh {
        let m = median(fresh);
        return (Verdict::TooFewFresh, m);
    }
    let m = median(fresh);
    if fresh.iter().any(|p| beyond(p, m, cfg.max_spread_bps)) {
        return (Verdict::Disagree, m);
    }
    if beyond(m, PEG, cfg.max_depeg_bps) {
        return (Verdict::OffPeg, m);
    }
    (Verdict::Ok, m)
}

#[cfg(test)]
mod test;
