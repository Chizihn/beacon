#![cfg(test)]

use super::*;
use soroban_sdk::testutils::Address as _;
use soroban_sdk::{symbol_short, Env};

#[contract]
struct MockPriceGuard;

#[contractimpl]
impl PriceGuardInterface for MockPriceGuard {
    fn check(env: Env, _asset: SupportedAsset) -> GuardResult {
        let passed: bool = env.storage().instance().get(&symbol_short!("passed")).unwrap();
        GuardResult {
            passed,
            readings: Vec::new(&env),
            spread_bps: 0,
            reason: if passed { symbol_short!("ok") } else { symbol_short!("spread") },
        }
    }
}

#[contract]
struct MockPool;

#[contractimpl]
impl PoolInterface for MockPool {
    fn submit(
        env: Env,
        from: Address,
        _spender: Address,
        _to: Address,
        requests: Vec<Request>,
    ) -> Positions {
        // Record that submit was actually called, and with how many
        // requests — the test asserts on this to prove the guard
        // genuinely gates the call rather than just gating something
        // upstream of it.
        env.storage()
            .instance()
            .set(&symbol_short!("called"), &true);
        env.storage()
            .instance()
            .set(&symbol_short!("nreqs"), &(requests.len() as u32));
        let _ = from;
        Positions {
            collateral: soroban_sdk::Map::new(&env),
            liabilities: soroban_sdk::Map::new(&env),
            supply: soroban_sdk::Map::new(&env),
        }
    }
}

fn setup(env: &Env, guard_passes: bool) -> (Address, Address, Address) {
    let guard_id = env.register(MockPriceGuard, ());
    env.as_contract(&guard_id, || {
        env.storage()
            .instance()
            .set(&symbol_short!("passed"), &guard_passes);
    });

    let pool_id = env.register(MockPool, ());

    let borrow_id = env.register(GuardedBorrow, ());
    let admin = Address::generate(env);
    let eth = Address::generate(env);
    let btc = Address::generate(env);
    let usdc = Address::generate(env);
    env.mock_all_auths();
    let client = GuardedBorrowClient::new(env, &borrow_id);
    client.initialize(&admin, &guard_id, &pool_id, &eth, &btc, &usdc);

    (borrow_id, guard_id, pool_id)
}

#[test]
fn borrows_when_guard_passes() {
    let env = Env::default();
    env.mock_all_auths();
    let (borrow_id, _, pool_id) = setup(&env, true);

    let client = GuardedBorrowClient::new(&env, &borrow_id);
    let user = Address::generate(&env);
    client.guarded_borrow(&user, &SupportedAsset::Eth, &100_0000000i128, &10_0000000i128);

    let was_called: bool = env.as_contract(&pool_id, || {
        env.storage().instance().get(&symbol_short!("called")).unwrap()
    });
    assert!(was_called, "pool.submit() should have been called when the guard passed");

    let nreqs: u32 = env.as_contract(&pool_id, || {
        env.storage().instance().get(&symbol_short!("nreqs")).unwrap()
    });
    assert_eq!(nreqs, 2, "expected one SupplyCollateral + one Borrow request");
}

#[test]
#[should_panic(expected = "Error(Contract, #2)")]
fn refuses_when_guard_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let (borrow_id, _, _) = setup(&env, false);

    let client = GuardedBorrowClient::new(&env, &borrow_id);
    let user = Address::generate(&env);
    // This must panic — the whole project's pitch rests on this call
    // never reaching the pool when the guard disagrees.
    client.guarded_borrow(&user, &SupportedAsset::Eth, &100_0000000i128, &10_0000000i128);
}

#[test]
fn does_not_call_pool_when_guard_fails() {
    let env = Env::default();
    env.mock_all_auths();
    let (borrow_id, _, pool_id) = setup(&env, false);

    let client = GuardedBorrowClient::new(&env, &borrow_id);
    let user = Address::generate(&env);
    let result = client.try_guarded_borrow(&user, &SupportedAsset::Eth, &100_0000000i128, &10_0000000i128);
    assert!(result.is_err());

    let was_called: Option<bool> = env.as_contract(&pool_id, || {
        env.storage().instance().get(&symbol_short!("called"))
    });
    assert!(
        was_called.is_none(),
        "pool.submit() must never be invoked when the guard check fails"
    );
}

#[test]
fn cannot_initialize_twice() {
    let env = Env::default();
    env.mock_all_auths();
    let (borrow_id, guard_id, pool_id) = setup(&env, true);

    let client = GuardedBorrowClient::new(&env, &borrow_id);
    let admin = Address::generate(&env);
    let eth = Address::generate(&env);
    let btc = Address::generate(&env);
    let usdc = Address::generate(&env);
    let result = client.try_initialize(&admin, &guard_id, &pool_id, &eth, &btc, &usdc);
    assert!(result.is_err());
}
