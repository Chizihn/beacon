#!/usr/bin/env node
/**
 * Watch the delegated agent act on its own, repeatedly, with nobody
 * running anything per attempt — the actual point of agent delegation
 * (see docs/ROADMAP.md Phase 5, and the README's agent-delegation
 * section): a human isn't present to click Borrow each time, so the
 * agent has to. One manual run of `scripts/agent-borrow.mjs` proves
 * the signing pipeline works; this proves it keeps working on its own
 * schedule, like a treasury bot topping up USDC automatically, until
 * the on-chain cap — not this script's own good behavior — stops it.
 *
 * Shares the exact same proven borrow logic as `agent-borrow.mjs` via
 * `scripts/lib/agent-borrow-core.mjs` — this is only a loop around it.
 *
 * Usage:
 *   node scripts/agent-autopilot.mjs <smartAccountAddress> <agentSecret> \
 *     <borrowRuleId> <poolRuleId> <tokenRuleId> \
 *     [tickCollateralEth=0.05] [tickBorrowUsdc=5] [intervalSeconds=15] [maxTicks]
 *
 * While this runs, open /app in a browser on the same wallet and
 * watch PositionPanel's numbers move on their own every tick.
 */
import { attemptAgentBorrow } from "./lib/agent-borrow-core.mjs";

const [
  smartAccountAddress,
  agentSecret,
  borrowRuleIdStr,
  poolRuleIdStr,
  tokenRuleIdStr,
  tickCollateralEth = "0.05",
  tickBorrowUsdc = "5",
  intervalSecondsStr = "15",
  maxTicksStr,
] = process.argv.slice(2);

if (!smartAccountAddress || !agentSecret || !borrowRuleIdStr || !poolRuleIdStr || !tokenRuleIdStr) {
  console.error(
    "Usage: node scripts/agent-autopilot.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [tickCollateralEth=0.05] [tickBorrowUsdc=5] [intervalSeconds=15] [maxTicks]"
  );
  process.exit(1);
}

const borrowRuleId = Number(borrowRuleIdStr);
const poolRuleId = Number(poolRuleIdStr);
const tokenRuleId = Number(tokenRuleIdStr);
const intervalMs = Number(intervalSecondsStr) * 1000;
const maxTicks = maxTicksStr ? Number(maxTicksStr) : Infinity;

function timestamp() {
  return new Date().toLocaleTimeString();
}

// A block from the cap or the price guard is the feature working as
// designed, not a bug — distinguished here so a demo audience reads
// the stop correctly instead of assuming the script crashed.
function isExpectedRefusal(error) {
  return /Auth, InvalidAction|GuardCheckFailed/i.test(error ?? "");
}

console.log(`[${timestamp()}] Starting autopilot — one tick every ${intervalSecondsStr}s`);
console.log(`[${timestamp()}] Each tick: ${tickCollateralEth} ETH collateral, borrow ${tickBorrowUsdc} USDC`);
console.log(`[${timestamp()}] Smart account: ${smartAccountAddress}`);

let tick = 0;
while (tick < maxTicks) {
  tick += 1;
  const result = await attemptAgentBorrow({
    smartAccountAddress,
    agentSecret,
    borrowRuleId,
    poolRuleId,
    tokenRuleId,
    collateralAmountEth: tickCollateralEth,
    borrowAmountUsdc: tickBorrowUsdc,
  });

  if (result.success) {
    console.log(`[${timestamp()}] tick ${tick}: borrowed ${tickBorrowUsdc} USDC against ${tickCollateralEth} ETH — tx ${result.hash}`);
  } else if (isExpectedRefusal(result.error)) {
    console.log(`[${timestamp()}] tick ${tick}: refused — ${result.error}`);
    console.log(`[${timestamp()}] stopped: the cap (or the price guard) did its job — this is the feature working, not a crash.`);
    process.exit(0);
  } else {
    console.error(`[${timestamp()}] tick ${tick}: unexpected error — ${result.error}`);
    console.error(`[${timestamp()}] stopped: unexpected error, not a known refusal.`);
    process.exit(1);
  }

  if (tick < maxTicks) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

console.log(`[${timestamp()}] stopped: reached maxTicks (${maxTicks}) without being refused.`);
