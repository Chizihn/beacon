import { NextRequest, NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { TESTNET } from "@/lib/config";
import { getTokenBalance, getPoolPosition } from "@/lib/stellar/accountClient";

/**
 * Server-side read of a wallet's actual collateral/USDC balances and
 * its current Blend position — the dashboard was previously just a
 * borrow form with no idea what the holder actually has, which makes
 * the whole thing hard to trust or even use correctly. Pure read, no
 * auth, no relayer, same "chain is the source of truth" shape as the
 * guard/rwa-prices routes.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ user: string }> }
) {
  const { user } = await params;
  if (!StrKey.isValidContract(user) && !StrKey.isValidEd25519PublicKey(user)) {
    return NextResponse.json(
      { error: "Invalid Stellar address — expected a C... contract or G... account address." },
      { status: 400 }
    );
  }
  const { eth, btc, usdc } = TESTNET.contracts.mockTokens;
  const pool = TESTNET.contracts.privateBlend.pool;

  try {
    const [ethBalance, btcBalance, usdcBalance, position] = await Promise.all([
      getTokenBalance(eth, user),
      getTokenBalance(btc, user),
      getTokenBalance(usdc, user),
      getPoolPosition(pool, user),
    ]);

    const asString = (rec: Record<string, bigint>) =>
      Object.fromEntries(Object.entries(rec).map(([addr, amount]) => [addr, amount.toString()]));

    return NextResponse.json(
      {
        balances: {
          eth: ethBalance.toString(),
          btc: btcBalance.toString(),
          usdc: usdcBalance.toString(),
        },
        position: {
          collateral: asString(position.collateral),
          liabilities: asString(position.liabilities),
          supply: asString(position.supply),
        },
        tokens: { eth, btc, usdc },
      },
      { headers: { "Cache-Control": "private, max-age=5" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to read account state" },
      { status: 500 }
    );
  }
}
