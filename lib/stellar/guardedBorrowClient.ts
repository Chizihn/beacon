import { type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { getContractClient, type NetworkName } from "@/lib/stellar/rpc";
import { type SupportedAsset } from "@/lib/stellar/priceGuardClient";

/**
 * Typed client for the guarded-borrow contract
 * (contracts/contracts/guarded-borrow), same pattern as
 * `priceGuardClient.ts` — a hand-written interface passed to
 * `Client.from<T>()`, not a generated bindings package (that
 * workflow, `stellar contract bindings typescript`, is itself
 * flagged deprecated by the installed CLI: "use the JavaScript
 * Stellar SDK instead" — confirmed by running its own `--help`, not
 * assumed from the docs page alone).
 *
 * Real signature confirmed from the contract source
 * (contracts/contracts/guarded-borrow/src/lib.rs):
 * `fn guarded_borrow(env, user: Address, collateral: SupportedAsset,
 * collateral_amount: i128, borrow_amount: i128) -> Positions`.
 * `Positions`' three `Map<u32, i128>` fields decode the same way
 * `lib/stellar/accountClient.ts`'s `PoolMethods.get_positions` already
 * does — as `[number, bigint][]`, not a plain object or JS `Map`.
 */

type ReserveEntry = readonly [number, bigint];

export interface Positions {
  collateral: ReserveEntry[];
  liabilities: ReserveEntry[];
  supply: ReserveEntry[];
}

export interface GuardedBorrowMethods {
  guarded_borrow(args: {
    user: string;
    collateral: SupportedAsset;
    collateral_amount: bigint;
    borrow_amount: bigint;
  }): Promise<AssembledTransaction<Positions>>;
}

export async function getGuardedBorrowClient(
  contractId: string,
  network: NetworkName = "testnet"
) {
  return getContractClient<GuardedBorrowMethods>(contractId, network);
}
