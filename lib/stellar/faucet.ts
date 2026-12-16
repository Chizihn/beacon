import "server-only";
import { Address, nativeToScVal } from "@stellar/stellar-sdk";
import { TESTNET } from "@/lib/config";
import { getTokenBalance } from "@/lib/stellar/accountClient";
import { invokeAsAdmin } from "@/lib/stellar/adminSigner";

/**
 * Lets a visitor with a brand-new wallet actually try the borrow flow
 * on the live site, instead of needing `beacon-blend-admin` minted to
 * them by hand over CLI (the only way this worked before the app was
 * ever deployed). One mint per address, enforced by checking the
 * current balance is still zero immediately before minting — good
 * enough for a hackathon demo on testnet tokens with no real value;
 * not a defense against a determined abuser, which isn't the threat
 * model here.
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

  const [ethBalance, btcBalance] = await Promise.all([
    getTokenBalance(eth, address),
    getTokenBalance(btc, address),
  ]);
  if (ethBalance > BigInt(0) || btcBalance > BigInt(0)) {
    return {
      success: false,
      error: "This address already holds test collateral — one faucet mint per address.",
    };
  }

  try {
    const [ethTx, btcTx] = await Promise.all([
      mint(eth, address, FAUCET_ETH_RAW),
      mint(btc, address, FAUCET_BTC_RAW),
    ]);
    return { success: true, ethTx, btcTx };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
