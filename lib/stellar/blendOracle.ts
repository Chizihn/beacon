import "server-only";
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { TESTNET } from "@/lib/config";
import { getContractClient } from "@/lib/stellar/rpc";
import { invokeAsAdmin } from "@/lib/stellar/adminSigner";
import { Asset, checkGuard, type SupportedAsset } from "@/lib/stellar/priceGuardClient";

/**
 * Keeps the private Blend pool's internal oracle fresh (`CDK77...`).
 * Unlike Reflector and RedStone, that oracle has no self-updating
 * feed, so Blend's pool rejects borrows (`PoolError::InvalidPrice =
 * 1210`) once ~24–27 hours pass without a `set_price` push — even when
 * Beacon's own price guard passes.
 */

const TARGET_DECIMALS = 7;
const FALLBACK_ETH_7D = BigInt(14_500_000_000); // ~$1,450
const FALLBACK_BTC_7D = BigInt(468_000_000_000); // ~$46,800
const USDC_7D = BigInt(10_000_000); // $1.00

// Default threshold well inside Blend's ~24-27h staleness window so an
// active deployment refreshes proactively without spamming transactions.
const DEFAULT_MAX_AGE_SECS = 12 * 3600;
const CHECK_COOLDOWN_MS = 5 * 60 * 1000;

interface BlendOracleMethods {
  last_timestamp(): Promise<AssembledTransaction<bigint>>;
}

export async function getBlendOracleLastTimestamp(): Promise<bigint> {
  const client = await getContractClient<BlendOracleMethods>(
    TESTNET.contracts.privateBlend.oracle,
    "testnet"
  );
  const tx = await client.last_timestamp();
  const sim = await tx.simulate();
  return sim.result;
}

function scaleTo7Decimals(price: bigint, decimals: number): bigint {
  if (decimals === TARGET_DECIMALS) return price;
  if (decimals > TARGET_DECIMALS) {
    return price / BigInt(10) ** BigInt(decimals - TARGET_DECIMALS);
  }
  return price * BigInt(10) ** BigInt(TARGET_DECIMALS - decimals);
}

async function livePriceOrFallback(asset: SupportedAsset, fallback: bigint): Promise<bigint> {
  try {
    const result = await checkGuard(asset);
    const reading = result.readings.find((r) => r.price > BigInt(0));
    if (!reading) return fallback;
    const scaled = scaleTo7Decimals(reading.price, reading.decimals);
    return scaled > BigInt(0) ? scaled : fallback;
  } catch {
    return fallback;
  }
}

export async function refreshBlendOracle(): Promise<{
  hash: string;
  timestamp: number;
  prices: [string, string, string];
}> {
  const [ethPrice, btcPrice] = await Promise.all([
    livePriceOrFallback(Asset.Eth, FALLBACK_ETH_7D),
    livePriceOrFallback(Asset.Btc, FALLBACK_BTC_7D),
  ]);
  const prices: [bigint, bigint, bigint] = [ethPrice, btcPrice, USDC_7D];
  const timestamp = Math.floor(Date.now() / 1000);

  // Confirmed order from `assets()` on CDK77...: [ETH, BTC, USDC], 7 decimals.
  const pricesVec = xdr.ScVal.scvVec(
    prices.map((p) => nativeToScVal(p, { type: "i128" }))
  );
  const hash = await invokeAsAdmin(TESTNET.contracts.privateBlend.oracle, "set_price", [
    pricesVec,
    nativeToScVal(BigInt(timestamp), { type: "u64" }),
  ]);

  return {
    hash,
    timestamp,
    prices: [ethPrice.toString(), btcPrice.toString(), USDC_7D.toString()],
  };
}

let inFlightRefresh: Promise<RefreshCheckResult> | null = null;
let lastFreshCheckAt = 0;

export type RefreshCheckResult =
  | { refreshed: true; hash: string; timestamp: number; prices: [string, string, string] }
  | { refreshed: false; reason: "missing_secret" | "cooldown" | "still_fresh"; lastTimestamp?: number };

export async function ensureBlendOracleFresh(
  maxAgeSecs: number = DEFAULT_MAX_AGE_SECS
): Promise<RefreshCheckResult> {
  if (!process.env.GUARD_ADMIN_SECRET) {
    return { refreshed: false, reason: "missing_secret" };
  }

  const nowMs = Date.now();
  if (nowMs - lastFreshCheckAt < CHECK_COOLDOWN_MS) {
    return { refreshed: false, reason: "cooldown" };
  }

  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async (): Promise<RefreshCheckResult> => {
    try {
      const lastTs = Number(await getBlendOracleLastTimestamp());
      const ageSecs = Math.floor(Date.now() / 1000) - lastTs;
      if (ageSecs <= maxAgeSecs) {
        lastFreshCheckAt = Date.now();
        return { refreshed: false, reason: "still_fresh", lastTimestamp: lastTs };
      }

      const result = await refreshBlendOracle();
      lastFreshCheckAt = Date.now();
      return { refreshed: true, ...result };
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}
