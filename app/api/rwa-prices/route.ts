import { NextResponse } from "next/server";
import { getRwaReadings } from "@/lib/stellar/redstoneRwaClient";

/**
 * Real, live mainnet prices for Centrifuge's actual deJAAA/deJTRSY
 * tokens — the transparency page's data source. No wallet connection
 * required, no guard logic (only one independent oracle source is
 * confirmed for these two tokens — see docs/RESEARCH.md), just the
 * real numbers, directly from chain.
 */
export async function GET() {
  try {
    const readings = await getRwaReadings();
    return NextResponse.json(
      { readings },
      { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=120" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to read RWA prices" },
      { status: 500 }
    );
  }
}
