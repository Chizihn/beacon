#![cfg(test)]

use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::{Env, U256};

// Minimal mock oracles matching the real Reflector/RedStone interfaces
// confirmed on testnet (see lib.rs's comments and docs/RESEARCH.md) — a
// live-network integration test isn't possible in a unit test, so these
// stand in for "an oracle that reports X at time Y".

#[contract]
struct MockReflector;

#[contractimpl]
impl ReflectorInterface for MockReflector {
    fn lastprice(env: Env, asset: ReflectorAsset) -> Option<ReflectorPriceData> {
        let _ = asset;
        let price: i128 = env.storage().instance().get(&symbol_short!("price")).unwrap();
        let timestamp: u64 = env.storage().instance().get(&symbol_short!("ts")).unwrap();
        Some(ReflectorPriceData { price, timestamp })
    }
    fn decimals(_env: Env) -> u32 {
        8
    }
}

#[contract]
struct MockRedstone;

#[contractimpl]
impl RedstoneInterface for MockRedstone {
    fn read_price_data_for_feed(env: Env, feed_id: String) -> RedstonePriceData {
        let _ = feed_id;
        let price: i128 = env.storage().instance().get(&symbol_short!("price")).unwrap();
        let ts_ms: u64 = env.storage().instance().get(&symbol_short!("ts")).unwrap();
        RedstonePriceData {
            package_timestamp: ts_ms,
            price: U256::from_u128(&env, price as u128),
            write_timestamp: ts_ms,
        }
    }
}

fn setup(
    env: &Env,
    reflector_price: i128,
    reflector_ts: u64,
    redstone_price: i128,
    redstone_ts_ms: u64,
) -> (Address, Address, Address) {
    let reflector_id = env.register(MockReflector, ());
    env.as_contract(&reflector_id, || {
        env.storage()
            .instance()
            .set(&symbol_short!("price"), &reflector_price);
        env.storage()
            .instance()
            .set(&symbol_short!("ts"), &reflector_ts);
    });

    let redstone_id = env.register(MockRedstone, ());
    env.as_contract(&redstone_id, || {
        env.storage()
            .instance()
            .set(&symbol_short!("price"), &redstone_price);
        env.storage()
            .instance()
            .set(&symbol_short!("ts"), &redstone_ts_ms);
    });

    let guard_id = env.register(PriceGuard, ());
    let admin = Address::generate(env);
    env.mock_all_auths();
    let client = PriceGuardClient::new(env, &guard_id);
    client.initialize(&admin, &reflector_id, &redstone_id, &100u32, &1800u64);

    (guard_id, reflector_id, redstone_id)
}

#[test]
fn passes_when_sources_agree_and_fresh() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000_000);

    // Both report ~$1500.00 at 8 decimals, timestamped now (RedStone in ms).
    let (guard_id, _, _) = setup(&env, 150_000_000_00, 1_000_000, 150_000_000_00, 1_000_000_000);

    let client = PriceGuardClient::new(&env, &guard_id);
    let result = client.check(&SupportedAsset::Eth);

    assert!(result.passed);
    assert_eq!(result.reason, symbol_short!("ok"));
    assert_eq!(result.readings.len(), 2);
    assert_eq!(result.spread_bps, 0);
}

#[test]
fn fails_on_wide_spread() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000_000);

    // Reflector says $1500, RedStone says $1600 — ~6.25% apart, over the
    // 1% (100 bps) threshold used in `setup`.
    let (guard_id, _, _) = setup(&env, 150_000_000_00, 1_000_000, 160_000_000_00, 1_000_000_000);

    let client = PriceGuardClient::new(&env, &guard_id);
    let result = client.check(&SupportedAsset::Eth);

    assert!(!result.passed);
    assert_eq!(result.reason, symbol_short!("spread"));
    assert!(result.spread_bps > 100);
}

#[test]
fn fails_on_stale_reading() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000_000);

    // Reflector's reading is from 3600s ago — over the 1800s staleness
    // threshold used in `setup`, even though both prices agree.
    let (guard_id, _, _) = setup(
        &env,
        150_000_000_00,
        1_000_000 - 3600,
        150_000_000_00,
        1_000_000_000,
    );

    let client = PriceGuardClient::new(&env, &guard_id);
    let result = client.check(&SupportedAsset::Eth);

    assert!(!result.passed);
    assert_eq!(result.reason, symbol_short!("stale"));
}

#[test]
fn cannot_initialize_twice() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000_000);
    let (guard_id, reflector_id, redstone_id) =
        setup(&env, 150_000_000_00, 1_000_000, 150_000_000_00, 1_000_000_000);

    let client = PriceGuardClient::new(&env, &guard_id);
    let admin = Address::generate(&env);
    let result = client.try_initialize(&admin, &reflector_id, &redstone_id, &100u32, &1800u64);
    assert!(result.is_err());
}

#[test]
fn admin_can_update_thresholds() {
    let env = Env::default();
    env.ledger().set_timestamp(1_000_000);
    // Stale under the original 1800s threshold used in `setup`.
    let (guard_id, _, _) = setup(
        &env,
        150_000_000_00,
        1_000_000 - 3600,
        150_000_000_00,
        1_000_000_000,
    );

    let client = PriceGuardClient::new(&env, &guard_id);
    assert!(!client.check(&SupportedAsset::Eth).passed);

    client.update_thresholds(&100u32, &7200u64);
    assert!(client.check(&SupportedAsset::Eth).passed);
}
