import "server-only";
import { nativeToScVal } from "@stellar/stellar-sdk";
import { TESTNET } from "@/lib/config";
import { invokeAsAdmin } from "@/lib/stellar/adminSigner";

/**
 * Admin-only control of the price guard's thresholds — for the
 * "simulate an oracle attack" demo (see `/api/demo/oracle-attack`),
 * not a normal app code path.
 */
export async function updateGuardThresholds(
  maxSpreadBps: number,
  maxStalenessSecs: number
): Promise<void> {
  // Real param order confirmed from the contract source
  // (contracts/contracts/price-guard/src/lib.rs):
  // fn update_thresholds(env, max_spread_bps: u32, max_staleness_secs: u64)
  await invokeAsAdmin(TESTNET.contracts.priceGuard, "update_thresholds", [
    nativeToScVal(maxSpreadBps, { type: "u32" }),
    nativeToScVal(maxStalenessSecs, { type: "u64" }),
  ]);
}

// The real, deployed thresholds (see lib/config.ts's comment and
// README.md's "Staleness and spread thresholds" section) — every
// "simulate attack" sequence must restore exactly these, every time,
// even on error.
export const REAL_MAX_SPREAD_BPS = 100;
export const REAL_MAX_STALENESS_SECS = 21600;
