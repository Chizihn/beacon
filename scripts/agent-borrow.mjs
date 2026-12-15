#!/usr/bin/env node
/**
 * Agent-side headless guarded borrow (Phase 5 — see docs/ROADMAP.md
 * and docs/ARCHITECTURE.md). Run this AFTER a holder has granted a
 * delegation via the browser UI (AgentDelegationPanel) — this script
 * only plays the agent's half, once.
 *
 * For watching the agent act repeatedly, on its own, without a human
 * running anything per attempt, see `scripts/agent-autopilot.mjs` —
 * both share the same proven core in `scripts/lib/agent-borrow-core.mjs`.
 *
 * Usage:
 *   node scripts/agent-borrow.mjs <smartAccountAddress> <agentSecret> \
 *     <borrowRuleId> <poolRuleId> <tokenRuleId> \
 *     [collateralAmountEth] [borrowAmountUsdc]
 */
import { attemptAgentBorrow } from "./lib/agent-borrow-core.mjs";

const [
  smartAccountAddress,
  agentSecret,
  borrowRuleIdStr,
  poolRuleIdStr,
  tokenRuleIdStr,
  collateralAmountEth = "0.5",
  borrowAmountUsdc = "10",
] = process.argv.slice(2);

if (!smartAccountAddress || !agentSecret || !borrowRuleIdStr || !poolRuleIdStr || !tokenRuleIdStr) {
  console.error(
    "Usage: node scripts/agent-borrow.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [collateralEth] [borrowUsdc]"
  );
  process.exit(1);
}

const result = await attemptAgentBorrow({
  smartAccountAddress,
  agentSecret,
  borrowRuleId: Number(borrowRuleIdStr),
  poolRuleId: Number(poolRuleIdStr),
  tokenRuleId: Number(tokenRuleIdStr),
  collateralAmountEth,
  borrowAmountUsdc,
});

console.log("Agent address:", result.agentAddress);
console.log("Smart account:", smartAccountAddress);
if (result.success) {
  console.log(`Borrow succeeded. tx: ${result.hash}`);
} else {
  console.error(`Borrow failed: ${result.error}`);
  process.exit(1);
}
