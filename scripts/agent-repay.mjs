#!/usr/bin/env node
/**
 * Agent-side headless repay/withdraw (Phase 5 — see docs/ROADMAP.md).
 * Run this AFTER granting the agent a fourth context rule (the USDC
 * repay cap, alongside the existing ETH borrow cap) via the browser.
 *
 * Usage:
 *   node scripts/agent-repay.mjs <smartAccountAddress> <agentSecret> \
 *     <poolRuleId> <usdcRuleId> \
 *     [repayAmountUsdc] [withdrawAmountCollateral] [collateralAsset=eth]
 */
import { attemptAgentRepay } from "./lib/agent-borrow-core.mjs";

const [
  smartAccountAddress,
  agentSecret,
  poolRuleIdStr,
  usdcRuleIdStr,
  repayAmountUsdc = "0",
  withdrawAmountCollateral = "0",
  collateralAsset = "eth",
] = process.argv.slice(2);

if (!smartAccountAddress || !agentSecret || !poolRuleIdStr || !usdcRuleIdStr) {
  console.error(
    "Usage: node scripts/agent-repay.mjs <smartAccountAddress> <agentSecret> <poolRuleId> <usdcRuleId> [repayUsdc] [withdrawCollateral] [collateralAsset=eth]"
  );
  process.exit(1);
}

const result = await attemptAgentRepay({
  smartAccountAddress,
  agentSecret,
  poolRuleId: Number(poolRuleIdStr),
  usdcRuleId: Number(usdcRuleIdStr),
  repayAmountUsdc,
  withdrawAmountCollateral,
  collateralAsset,
});

console.log("Agent address:", result.agentAddress);
console.log("Smart account:", smartAccountAddress);
if (result.success) {
  console.log(`Repay/withdraw succeeded. tx: ${result.hash}`);
} else {
  console.error(`Repay/withdraw failed: ${result.error}`);
  process.exit(1);
}
