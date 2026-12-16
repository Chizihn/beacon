import { NextResponse } from "next/server";
import { Asset, checkGuard, type GuardResult } from "@/lib/stellar/priceGuardClient";
import {
  updateGuardThresholds,
  REAL_MAX_SPREAD_BPS,
  REAL_MAX_STALENESS_SECS,
} from "@/lib/stellar/guardAdmin";

/**
 * "Simulate an oracle attack" — the live demo moment for the guard's
 * whole reason to exist. Doesn't fabricate a price (that would make
 * the demo itself dishonest); it tightens the guard's real threshold
 * to a level today's genuine Reflector/RedStone spread exceeds, so
 * the exact same live, real oracle readings this app always uses get
 * correctly refused, then restores the real threshold immediately
 * after — in a `finally`, so a thrown error mid-sequence can never
 * leave the shared, real contract stuck at the tightened setting for
 * every other user of this app.
 */

const ATTACK_MAX_SPREAD_BPS = 1;
const ATTACK_MAX_STALENESS_SECS = 1;

function serialize(result: GuardResult) {
  return {
    passed: result.passed,
    spreadBps: result.spread_bps,
    reason: result.reason,
    readings: result.readings.map((r) => ({
      source: r.source,
      price: r.price.toString(),
      decimals: r.decimals,
      timestamp: r.timestamp.toString(),
    })),
  };
}

// Serialize the whole before -> tighten -> during -> restore -> after
// sequence in-process: `invokeAsAdmin` already serializes individual
// transactions, but without a sequence-level lock two concurrent clicks
// could interleave so one reads `before` while the other has tightened
// the shared contract.
let attackQueue: Promise<unknown> = Promise.resolve();

async function runAttackSequence() {
  const before = await checkGuard(Asset.Eth);

  await updateGuardThresholds(ATTACK_MAX_SPREAD_BPS, ATTACK_MAX_STALENESS_SECS);
  let during: GuardResult;
  try {
    during = await checkGuard(Asset.Eth);
  } finally {
    await updateGuardThresholds(REAL_MAX_SPREAD_BPS, REAL_MAX_STALENESS_SECS);
  }

  const after = await checkGuard(Asset.Eth);

  return {
    before: serialize(before),
    during: serialize(during),
    after: serialize(after),
  };
}

export async function POST() {
  const run = attackQueue.then(() => runAttackSequence());
  attackQueue = run.catch(() => undefined);

  try {
    const body = await run;
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Oracle-attack simulation failed unexpectedly",
      },
      { status: 500 }
    );
  }
}
