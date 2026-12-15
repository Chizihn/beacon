import "server-only";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { TESTNET } from "@/lib/config";

const execFileAsync = promisify(execFile);

/**
 * Admin-only control of the price guard's thresholds — for the
 * "simulate an oracle attack" demo (see `/api/demo/oracle-attack`),
 * not a normal app code path.
 *
 * The real admin for the price-guard contract is `beacon-blend-admin`
 * (confirmed live: `beacon-dev-deployer`, the relayer's own key,
 * was refused with "Missing signing key" for this exact call) — a
 * different key than `RELAYER_SECRET`, and one this app has never
 * needed a secret for anywhere else. Rather than adding a second raw
 * secret to the server's env, this shells out to the already-
 * authenticated `stellar` CLI, which already holds that identity
 * locally. Deliberately a demo-only shortcut: it only works on a
 * machine with `beacon-blend-admin` configured in `stellar keys`, not
 * on a deployed server — said plainly, not glossed over, same as
 * every other stated limitation in this project.
 */
const GUARD_ADMIN_IDENTITY = "beacon-blend-admin";

async function invokeGuardAdmin(args: string[]): Promise<void> {
  await execFileAsync("stellar", [
    "contract",
    "invoke",
    "--id",
    TESTNET.contracts.priceGuard,
    "--source-account",
    GUARD_ADMIN_IDENTITY,
    "--network",
    "testnet",
    "--",
    ...args,
  ]);
}

export async function updateGuardThresholds(
  maxSpreadBps: number,
  maxStalenessSecs: number
): Promise<void> {
  await invokeGuardAdmin([
    "update_thresholds",
    "--max_spread_bps",
    String(maxSpreadBps),
    "--max_staleness_secs",
    String(maxStalenessSecs),
  ]);
}

// The real, deployed thresholds (see lib/config.ts's comment and
// README.md's "Staleness and spread thresholds" section) — every
// "simulate attack" sequence must restore exactly these, every time,
// even on error.
export const REAL_MAX_SPREAD_BPS = 100;
export const REAL_MAX_STALENESS_SECS = 21600;
