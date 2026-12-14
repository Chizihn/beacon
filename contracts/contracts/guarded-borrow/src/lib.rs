#![no_std]
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error,
    Address, Env, Vec,
};

// --- The price guard's real interface (contracts/contracts/price-guard),
// matched exactly so the XDR layout lines up for the cross-contract call.
// Kept as a plain mirror here rather than a shared crate dependency — two
// small contracts, not worth a shared-types crate for this project's size.

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[contracttype]
pub enum SupportedAsset {
    Eth,
    Btc,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct OracleReading {
    pub source: soroban_sdk::Symbol,
    pub price: i128,
    pub decimals: u32,
    pub timestamp: u64,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct GuardResult {
    pub passed: bool,
    pub readings: Vec<OracleReading>,
    pub spread_bps: u32,
    pub reason: soroban_sdk::Symbol,
}

#[contractclient(name = "PriceGuardClient")]
pub trait PriceGuardInterface {
    fn check(env: Env, asset: SupportedAsset) -> GuardResult;
}

// --- Blend's real pool interface, confirmed against the live private
// pool this contract targets (contracts/contracts/price-guard's sibling
// Phase 3 deployment) — see docs/ARCHITECTURE.md and docs/RESEARCH.md.

#[contracttype]
#[derive(Clone)]
pub struct Request {
    pub request_type: u32,
    pub address: Address,
    pub amount: i128,
}

// Blend's actual Positions type (pool/src/pool/user.rs) — only the
// shape needed here: three maps keyed by reserve index, used solely as
// an opaque return value we pass through, not inspected field-by-field.
#[contracttype]
#[derive(Clone)]
pub struct Positions {
    pub collateral: soroban_sdk::Map<u32, i128>,
    pub liabilities: soroban_sdk::Map<u32, i128>,
    pub supply: soroban_sdk::Map<u32, i128>,
}

#[contractclient(name = "PoolClient")]
pub trait PoolInterface {
    fn submit(
        env: Env,
        from: Address,
        spender: Address,
        to: Address,
        requests: Vec<Request>,
    ) -> Positions;
}

const REQUEST_TYPE_SUPPLY_COLLATERAL: u32 = 2;
const REQUEST_TYPE_BORROW: u32 = 4;

#[contracttype]
pub enum DataKey {
    Admin,
    PriceGuard,
    Pool,
    EthToken,
    BtcToken,
    UsdcToken,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
pub enum GuardedBorrowError {
    AlreadyInitialized = 1,
    GuardCheckFailed = 2,
}

#[contract]
pub struct GuardedBorrow;

#[contractimpl]
impl GuardedBorrow {
    pub fn initialize(
        env: Env,
        admin: Address,
        price_guard: Address,
        pool: Address,
        eth_token: Address,
        btc_token: Address,
        usdc_token: Address,
    ) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, GuardedBorrowError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::PriceGuard, &price_guard);
        env.storage().instance().set(&DataKey::Pool, &pool);
        env.storage().instance().set(&DataKey::EthToken, &eth_token);
        env.storage().instance().set(&DataKey::BtcToken, &btc_token);
        env.storage().instance().set(&DataKey::UsdcToken, &usdc_token);
    }

    /// Supplies `collateral_amount` of `collateral` as Blend collateral and
    /// borrows `borrow_amount` of mock USDC against it, in one atomic
    /// Blend `submit()` call — but only after calling the price guard
    /// first and refusing the whole transaction if it doesn't pass. This
    /// is the one behavior the entire project's pitch rests on: a
    /// malicious or stale frontend cannot skip this check, because it's
    /// enforced here, on-chain, not just in a UI.
    pub fn guarded_borrow(
        env: Env,
        user: Address,
        collateral: SupportedAsset,
        collateral_amount: i128,
        borrow_amount: i128,
    ) -> Positions {
        user.require_auth();

        let price_guard: Address = env.storage().instance().get(&DataKey::PriceGuard).unwrap();
        let guard_client = PriceGuardClient::new(&env, &price_guard);
        let guard_result = guard_client.check(&collateral);
        if !guard_result.passed {
            panic_with_error!(&env, GuardedBorrowError::GuardCheckFailed);
        }

        let collateral_token: Address = match collateral {
            SupportedAsset::Eth => env.storage().instance().get(&DataKey::EthToken).unwrap(),
            SupportedAsset::Btc => env.storage().instance().get(&DataKey::BtcToken).unwrap(),
        };
        let usdc_token: Address = env.storage().instance().get(&DataKey::UsdcToken).unwrap();
        let pool: Address = env.storage().instance().get(&DataKey::Pool).unwrap();

        let mut requests: Vec<Request> = Vec::new(&env);
        requests.push_back(Request {
            request_type: REQUEST_TYPE_SUPPLY_COLLATERAL,
            address: collateral_token,
            amount: collateral_amount,
        });
        requests.push_back(Request {
            request_type: REQUEST_TYPE_BORROW,
            address: usdc_token,
            amount: borrow_amount,
        });

        let pool_client = PoolClient::new(&env, &pool);
        pool_client.submit(&user, &user, &user, &requests)
    }
}

mod test;
