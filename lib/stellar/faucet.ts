import "server-only";
import { Address, nativeToScVal } from "@stellar/stellar-sdk";
import { TESTNET } from "@/lib/config";
import { getPoolPosition, getTokenBalance } from "@/lib/stellar/accountClient";
import { invokeAsAdmin } from "@/lib/stellar/adminSigner";

/**
 * Lets a visitor with a brand-new wallet actually try the borrow flow
 * on the live site, instead of needing `beacon-blend-admin` minted to
 * them by hand over CLI (the only way this worked before the app was
 * ever deployed).
 *
 * One mint per address: checks wallet balance *and* pool position
 * (collateral/liabilities) are still zero immediately before minting
 * — not just wallet balance alone, which a holder could trivially
 * reset to zero just by supplying the minted collateral to the pool,
 * then requesting again. Still not a defense against someone who
 * creates a fresh wallet each time, but that needs an actual passkey
 * ceremony per attempt — real friction, unlike a faucet that hands
 * funds to any bare address someone can generate for free.
 */

// Enough to try a real borrow comfortably, same scale as every other
// test wallet funded this session.
const FAUCET_ETH_RAW = BigInt(5_000_000); // 0.5 ETH, 7 decimals
const FAUCET_BTC_RAW = BigInt(5_000_000); // 0.5 BTC, 7 decimals

export type FaucetResult =
  | { success: true; ethTx: string; btcTx: string }
  | { success: false; error: string };

async function mint(tokenAddress: string, to: string, amountRaw: bigint): Promise<string> {
  return invokeAsAdmin(tokenAddress, "mint", [
    new Address(to).toScVal(),
    nativeToScVal(amountRaw, { type: "i128" }),
  ]);
}

export async function fundTestCollateral(address: string): Promise<FaucetResult> {
  const { eth, btc } = TESTNET.contracts.mockTokens;
  const pool = TESTNET.contracts.privateBlend.pool;

  const [ethBalance, btcBalance, position] = await Promise.all([
    getTokenBalance(eth, address),
    getTokenBalance(btc, address),
    getPoolPosition(pool, address),
  ]);
  const hasAnyCollateralOrDebt =
    Object.values(position.collateral).some((v) => v > BigInt(0)) ||
    Object.values(position.liabilities).some((v) => v > BigInt(0));
  if (ethBalance > BigInt(0) || btcBalance > BigInt(0) || hasAnyCollateralOrDebt) {
    return {
      success: false,
      error: "This address already holds or has used test collateral — one faucet mint per address.",
    };
  }

  try {
    // Sequential, not Promise.all: both mints sign with the same
    // admin account, and `invokeAsAdmin` now serializes concurrent
    // calls internally — but staying sequential here keeps that
    // safety obvious without needing to know that detail.
    const ethTx = await mint(eth, address, FAUCET_ETH_RAW);
    const btcTx = await mint(btc, address, FAUCET_BTC_RAW);
    return { success: true, ethTx, btcTx };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
