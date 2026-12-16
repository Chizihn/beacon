import { NextRequest, NextResponse } from "next/server";
import { ensureBlendOracleFresh, refreshBlendOracle } from "@/lib/stellar/blendOracle";

/**
 * Refreshes the private Blend pool's internal oracle (`CDK77...`) if
 * stale (GET — safe for scheduled cron pings) or unconditionally
 * (POST). Optional `CRON_SECRET` bearer check when that env var is
 * configured.
 */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await ensureBlendOracleFresh();
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Oracle refresh check failed" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await refreshBlendOracle();
    return NextResponse.json({ refreshed: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Oracle refresh failed" },
      { status: 500 }
    );
  }
}
