#![no_std]
use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, panic_with_error,
    symbol_short, Address, Env, String, Symbol, Vec, U256,
};

// --- Reflector's real interface, confirmed 2026-12-14 via direct
// `stellar contract invoke` calls against the live testnet contract
// (CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63), not just
// docs — see docs/RESEARCH.md. ---

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ReflectorAsset {
    Stellar(Address),
    Other(Symbol),
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct ReflectorPriceData {
    pub price: i128,
    pub timestamp: u64,
}

#[contractclient(name = "ReflectorClient")]
pub trait ReflectorInterface {
    fn lastprice(env: Env, asset: ReflectorAsset) -> Option<ReflectorPriceData>;
    fn decimals(env: Env) -> u32;
}

// --- RedStone's real testnet multi-feed interface, confirmed
// 2026-12-14 the same way (CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3).
// Different shape from Reflector: keyed by a plain String feed id, no
// `decimals()` call on this adapter (RedStone's documented standard is
// 8 decimals — there's no on-chain way to confirm that for this
// specific contract, so it's an assumption, stated plainly here). ---

// `price` is a u256 on this contract (confirmed via diagnostic events
// from a real failing call — it is NOT i128, unlike the per-feed
// contracts RedStone deploys on mainnet for deJAAA/deJTRSY). Get this
// wrong and the cross-contract call traps the VM; see
// `redstone_price_to_i128` below for the conversion.
#[contracttype]
#[derive(Clone, Debug)]
pub struct RedstonePriceData {
    pub package_timestamp: u64,
    pub price: U256,
    pub write_timestamp: u64,
}

#[contractclient(name = "RedstoneClient")]
pub trait RedstoneInterface {
    fn read_price_data_for_feed(env: Env, feed_id: String) -> RedstonePriceData;
}

const REDSTONE_ASSUMED_DECIMALS: u32 = 8;

/// RedStone's price is a u256; real price magnitudes fit comfortably in
/// i128, so this takes the low 16 bytes of the big-endian encoding and
/// saturates to i128::MAX if the high bytes are ever non-zero (would
/// mean a price larger than ~1.7e38 units — not a real scenario, but
/// handled rather than silently truncated).
fn redstone_price_to_i128(v: &U256) -> i128 {
    let bytes = v.to_be_bytes();
    let len = bytes.len();
    for i in 0..(len - 16) {
        if bytes.get(i).unwrap_or(0) != 0 {
            return i128::MAX;
        }
    }
    let mut result: u128 = 0;
    for i in (len - 16)..len {
        result = (result << 8) | (bytes.get(i).unwrap_or(0) as u128);
    }
    result.try_into().unwrap_or(i128::MAX)
}

/// Kept deliberately to the two assets this demo actually uses as
/// stand-in collateral (see docs/SCOPE.md item 2) — wETH and wBTC,
/// the real testnet reserves both Reflector and RedStone genuinely
/// price. Not a generic/open asset registry; that would be premature
/// for a two-asset demo.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[contracttype]
pub enum SupportedAsset {
    Eth,
    Btc,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct OracleReading {
    pub source: Symbol,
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
    /// "ok" | "stale" | "spread" | "missing_reading"
    pub reason: Symbol,
}

#[contracttype]
pub enum DataKey {
    Admin,
    Reflector,
    Redstone,
    MaxSpreadBps,
    MaxStalenessSecs,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
pub enum GuardError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
}

#[contract]
pub struct PriceGuard;

#[contractimpl]
impl PriceGuard {
    /// `max_spread_bps` and `max_staleness_secs` are chosen for the
    /// demo's actual collateral (wETH/wBTC — liquid, fast-moving crypto),
    /// not for a slow-moving tokenized treasury; see the README for the
    /// reasoning once real values are picked and justified there.
    pub fn initialize(
        env: Env,
        admin: Address,
        reflector: Address,
        redstone: Address,
        max_spread_bps: u32,
        max_staleness_secs: u64,
    ) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic_with_error!(&env, GuardError::AlreadyInitialized);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Reflector, &reflector);
        env.storage().instance().set(&DataKey::Redstone, &redstone);
        env.storage()
            .instance()
            .set(&DataKey::MaxSpreadBps, &max_spread_bps);
        env.storage()
            .instance()
            .set(&DataKey::MaxStalenessSecs, &max_staleness_secs);
    }

    /// Admin-only: retune the thresholds without redeploying. Needed
    /// in practice — RedStone's testnet feed update cadence turned out
    /// to be far slower and less reliable than its mainnet one (see
    /// docs/RESEARCH.md), so a threshold picked before live-testing
    /// against it needed revising after the fact. Production/mainnet
    /// use against a genuinely liquid asset should use much tighter
    /// numbers than testnet's infra reliability forces here.
    pub fn update_thresholds(env: Env, max_spread_bps: u32, max_staleness_secs: u64) {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .unwrap_or_else(|| panic_with_error!(&env, GuardError::NotInitialized));
        admin.require_auth();
        env.storage()
            .instance()
            .set(&DataKey::MaxSpreadBps, &max_spread_bps);
        env.storage()
            .instance()
            .set(&DataKey::MaxStalenessSecs, &max_staleness_secs);
    }

    /// Reads both oracles for `asset`, computes the spread between them
    /// and each reading's staleness, and returns a verdict plus the raw
    /// readings — callers (and the frontend) get the actual numbers, not
    /// just a pass/fail flag, per docs/ARCHITECTURE.md's design. No auth
    /// required: this is a read, freely cross-callable by any contract
    /// or simulated directly by the frontend.
    pub fn check(env: Env, asset: SupportedAsset) -> GuardResult {
        let reflector_addr: Address = env.storage().instance().get(&DataKey::Reflector).unwrap();
        let redstone_addr: Address = env.storage().instance().get(&DataKey::Redstone).unwrap();
        let max_spread_bps: u32 = env.storage().instance().get(&DataKey::MaxSpreadBps).unwrap();
        let max_staleness: u64 = env
            .storage()
            .instance()
            .get(&DataKey::MaxStalenessSecs)
            .unwrap();

        let (reflector_symbol, redstone_feed_id) = match asset {
            SupportedAsset::Eth => (
                Symbol::new(&env, "ETH"),
                String::from_str(&env, "ETH"),
            ),
            SupportedAsset::Btc => (
                Symbol::new(&env, "BTC"),
                String::from_str(&env, "BTC"),
            ),
        };

        let mut readings: Vec<OracleReading> = Vec::new(&env);
        let now = env.ledger().timestamp();

        let reflector_client = ReflectorClient::new(&env, &reflector_addr);
        let reflector_decimals = reflector_client.decimals();
        if let Some(pd) = reflector_client.lastprice(&ReflectorAsset::Other(reflector_symbol)) {
            readings.push_back(OracleReading {
                source: symbol_short!("reflectr"),
                price: pd.price,
                decimals: reflector_decimals,
                timestamp: pd.timestamp,
            });
        }

        let redstone_client = RedstoneClient::new(&env, &redstone_addr);
        let rd = redstone_client.read_price_data_for_feed(&redstone_feed_id);
        readings.push_back(OracleReading {
            source: symbol_short!("redstone"),
            price: redstone_price_to_i128(&rd.price),
            decimals: REDSTONE_ASSUMED_DECIMALS,
            // RedStone's timestamps are milliseconds; the ledger's is seconds.
            timestamp: rd.write_timestamp / 1000,
        });

        if readings.len() < 2 {
            return GuardResult {
                passed: false,
                readings,
                spread_bps: 0,
                reason: symbol_short!("missing"),
            };
        }

        for r in readings.iter() {
            let age = now.saturating_sub(r.timestamp);
            if age > max_staleness {
                return GuardResult {
                    passed: false,
                    readings: readings.clone(),
                    spread_bps: 0,
                    reason: symbol_short!("stale"),
                };
            }
        }

        let max_decimals = readings.iter().map(|r| r.decimals).max().unwrap();
        let mut normalized: Vec<i128> = Vec::new(&env);
        for r in readings.iter() {
            let scale = 10i128.pow(max_decimals - r.decimals);
            normalized.push_back(r.price.saturating_mul(scale));
        }
        let min = normalized.iter().min().unwrap();
        let max = normalized.iter().max().unwrap();

        let spread_bps: u32 = if min > 0 {
            (((max - min).saturating_mul(10_000)) / min)
                .try_into()
                .unwrap_or(u32::MAX)
        } else {
            u32::MAX
        };

        let passed = spread_bps <= max_spread_bps;
        GuardResult {
            passed,
            readings,
            spread_bps,
            reason: if passed {
                symbol_short!("ok")
            } else {
                symbol_short!("spread")
            },
        }
    }
}

mod test;
