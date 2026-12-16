import { NextRequest, NextResponse } from "next/server";
import { ensureBlendOracleFresh } from "@/lib/stellar/blendOracle";
import { Asset, checkGuard, type SupportedAsset } from "@/lib/stellar/priceGuardClient";

/**
 * Server-side read of the price-guard contract's live verdict — one
 * reusable path for both the interactive guard panel and the public
 * transparency page, rather than each calling the chain independently.
 * Pure read, no auth, no relayer involved.
 */

const SUPPORTED: Record<string, SupportedAsset> = {
  eth: Asset.Eth,
  btc: Asset.Btc,
};

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ asset: string }> }
) {
  const { asset: assetParam } = await params;
  const asset = SUPPORTED[assetParam.toLowerCase()];

  if (!asset) {
    return NextResponse.json(
      { error: `Unsupported asset "${assetParam}". Supported: ${Object.keys(SUPPORTED).join(", ")}` },
      { status: 400 }
    );
  }

  try {
    const [result] = await Promise.all([
      checkGuard(asset),
      ensureBlendOracleFresh().catch(() => undefined),
    ]);
    return NextResponse.json(
      {
        passed: result.passed,
        spreadBps: result.spread_bps,
        reason: result.reason,
        readings: result.readings.map((r) => ({
          source: r.source,
          price: r.price.toString(),
          decimals: r.decimals,
          timestamp: r.timestamp.toString(),
        })),
      },
      { headers: { "Cache-Control": "public, max-age=10, stale-while-revalidate=30" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Guard check failed" },
      { status: 500 }
    );
  }
}
