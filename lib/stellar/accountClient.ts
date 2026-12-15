import { type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { getContractClient, type NetworkName } from "@/lib/stellar/rpc";

/**
 * Reads a holder's actual token balances and Blend pool position —
 * the piece the dashboard was missing: a borrow form with no sense
 * of what collateral you actually have, or what you already owe.
 *
 * Blend's pool `get_positions` decodes `collateral`/`liabilities`/
 * `supply` as arrays of `[reserveIndex, amount]` tuples, NOT a JS Map
 * and NOT a plain object — confirmed by calling it directly against
 * a wallet with a real position, not assumed from the Rust side's
 * `Map<u32, i128>` type.
 */

interface TokenMethods {
  balance(args: { id: string }): Promise<AssembledTransaction<bigint>>;
}

export async function getTokenBalance(
  tokenAddress: string,
  holder: string,
  network: NetworkName = "testnet"
): Promise<bigint> {
  const client = await getContractClient<TokenMethods>(tokenAddress, network);
  const tx = await client.balance({ id: holder });
  const sim = await tx.simulate();
  return sim.result;
}

type ReserveEntry = readonly [number, bigint];

interface PoolMethods {
  get_reserve_list(): Promise<AssembledTransaction<string[]>>;
  get_positions(args: {
    address: string;
  }): Promise<
    AssembledTransaction<{
      collateral: ReserveEntry[];
      liabilities: ReserveEntry[];
      supply: ReserveEntry[];
    }>
  >;
}

export async function getPoolClient(poolAddress: string, network: NetworkName = "testnet") {
  return getContractClient<PoolMethods>(poolAddress, network);
}

// A pool's reserve order is fixed at setup and never changes
// afterwards — safe to cache forever rather than re-reading it on
// every single position fetch.
const reserveListCache = new Map<string, Promise<string[]>>();

/** Reserve index -> token address, by calling the pool directly
 * rather than hardcoding an order that could change with a redeploy. */
export async function getReserveList(
  poolAddress: string,
  network: NetworkName = "testnet"
): Promise<string[]> {
  const key = `${network}:${poolAddress}`;
  const cached = reserveListCache.get(key);
  if (cached) return cached;

  const promise = (async () => {
    const client = await getPoolClient(poolAddress, network);
    const tx = await client.get_reserve_list();
    const sim = await tx.simulate();
    return sim.result;
  })();
  reserveListCache.set(key, promise);
  return promise;
}

export interface PoolPosition {
  collateral: Record<string, bigint>;
  liabilities: Record<string, bigint>;
  supply: Record<string, bigint>;
}

/** Same shape as `get_positions`, but keyed by token address instead
 * of the raw reserve index — callers shouldn't need to know Blend's
 * internal reserve ordering. */
export async function getPoolPosition(
  poolAddress: string,
  holder: string,
  network: NetworkName = "testnet"
): Promise<PoolPosition> {
  const client = await getPoolClient(poolAddress, network);
  const [reserveList, tx] = await Promise.all([
    getReserveList(poolAddress, network),
    client.get_positions({ address: holder }),
  ]);
  const sim = await tx.simulate();

  const byAddress = (entries: ReserveEntry[]): Record<string, bigint> =>
    Object.fromEntries(entries.map(([index, amount]) => [reserveList[index], amount]));

  return {
    collateral: byAddress(sim.result.collateral),
    liabilities: byAddress(sim.result.liabilities),
    supply: byAddress(sim.result.supply),
  };
}
