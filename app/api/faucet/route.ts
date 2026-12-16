import { NextRequest, NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { fundTestCollateral } from "@/lib/stellar/faucet";

/**
 * Lets a visitor with a brand-new wallet get test collateral without
 * needing `beacon-blend-admin` minted to them by hand over CLI — the
 * only way this worked before the app was deployed anywhere.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const { address } = (body ?? {}) as { address?: unknown };
  if (typeof address !== "string" || !StrKey.isValidContract(address)) {
    return NextResponse.json(
      { success: false, error: "Expected { address: string } — a smart account's C-address" },
      { status: 400 }
    );
  }

  const result = await fundTestCollateral(address);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
