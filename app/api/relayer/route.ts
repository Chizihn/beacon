import { NextRequest, NextResponse } from "next/server";
import { submitHostFunction } from "@/lib/relayer";

/**
 * Matches smart-account-kit's RelayerClient.send() request body exactly
 * (confirmed from its installed dist/relayer.js, not just docs):
 * `JSON.stringify({ func, auth })`. See lib/relayer.ts for the full
 * picture, including why this is a self-hosted single-account relayer
 * rather than the OpenZeppelin-Relayer-Channels-backed reference proxy.
 */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON body", errorCode: "INVALID_PARAMS" },
      { status: 400 }
    );
  }

  const { func, auth } = (body ?? {}) as { func?: unknown; auth?: unknown };

  if (typeof func !== "string" || !Array.isArray(auth) || !auth.every((a) => typeof a === "string")) {
    return NextResponse.json(
      { success: false, error: "Expected { func: string, auth: string[] }", errorCode: "INVALID_PARAMS" },
      { status: 400 }
    );
  }

  try {
    const result = await submitHostFunction(func, auth as string[]);
    return NextResponse.json(result, { status: result.success ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Relayer failed unexpectedly",
      },
      { status: 500 }
    );
  }
}
