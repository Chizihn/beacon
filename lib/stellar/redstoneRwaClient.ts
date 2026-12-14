import { Client, type AssembledTransaction, type Result } from "@stellar/stellar-sdk/contract";
import { MAINNET } from "@/lib/config";
import { getNetworkConfig } from "@/lib/stellar/rpc";

/**
 * Typed clients for RedStone's real, live, per-feed mainnet contracts
 * for Centrifuge's deJAAA/deJTRSY — a different shape from the
 * testnet multi-feed adapter the price-guard contract reads (no
 * `feed_id` argument; each of these is its own dedicated contract).
 * Confirmed live on-chain 2026-12-14 — see docs/RESEARCH.md.
 */

export interface RedstonePriceData {
  package_timestamp: bigint;
  price: bigint;
  write_timestamp: bigint;
}

// `read_price_data` returns a Rust `Result<T, E>` (confirmed by
// logging the raw simulate() result, not assumed) — `decimals` does
// not need unwrapping, but decodes as a `bigint` at runtime despite
// being a u32 (also confirmed by logging, not assumed from the
// u32->number convention documented for other calls).
interface RedstoneFeedMethods {
  read_price_data(): Promise<AssembledTransaction<Result<RedstonePriceData>>>;
  decimals(): Promise<AssembledTransaction<bigint>>;
}

async function getFeedClient(contractId: string) {
  const cfg = getNetworkConfig("mainnet");
  return Client.from<RedstoneFeedMethods>({
    contractId,
    networkPassphrase: cfg.networkPassphrase,
    rpcUrl: cfg.rpcUrl,
  });
}

export interface RwaReading {
  symbol: "deJAAA" | "deJTRSY";
  price: string;
  decimals: number;
  timestamp: string;
}

async function readFeed(contractId: string, symbol: RwaReading["symbol"]): Promise<RwaReading> {
  const client = await getFeedClient(contractId);
  const [priceTx, decimalsTx] = await Promise.all([client.read_price_data(), client.decimals()]);
  const [priceSim, decimalsSim] = await Promise.all([priceTx.simulate(), decimalsTx.simulate()]);
  const price = priceSim.result.unwrap();
  const decimals = Number(decimalsSim.result);
  return {
    symbol,
    price: price.price.toString(),
    decimals,
    timestamp: (price.write_timestamp / BigInt(1000)).toString(),
  };
}

/** Reads both real mainnet feeds directly — no guard/spread logic,
 * since only one independent source is confirmed for these two
 * tokens (see docs/RESEARCH.md); this is a transparency reading, not
 * a pass/fail verdict. */
export async function getRwaReadings(): Promise<RwaReading[]> {
  const [deJAAA, deJTRSY] = await Promise.all([
    readFeed(MAINNET.redstoneRwaFeeds.deJAAA, "deJAAA"),
    readFeed(MAINNET.redstoneRwaFeeds.deJTRSY, "deJTRSY"),
  ]);
  return [deJAAA, deJTRSY];
}
