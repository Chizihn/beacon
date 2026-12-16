#!/usr/bin/env node
/**
 * Beacon as an MCP tool: lets any AI agent — not just a script a
 * developer runs by hand — call the exact same guarded-borrow and
 * agent-delegation mechanism this whole project is built around.
 *
 * The point isn't that an agent *can* call these — it's that nothing
 * here grants the agent any authority beyond what the smart account's
 * own on-chain delegation already allows. `agent_borrow` has no cap of
 * its own; the contract does. See README.md's "An AI agent can use
 * this directly" section and docs/ROADMAP.md Phase 5.
 *
 * API confirmed from the real, installed `@modelcontextprotocol/server`
 * v2.5.0 type definitions (its own README's minimal example describes
 * a different, not-yet-installed point release) — `serveStdio(factory)`
 * where the factory constructs and returns one `McpServer`, not a
 * separately-instantiated transport.
 *
 * Usage: node mcp-server/index.mjs (requires `pnpm dev` already
 * running — both the read tools and agent_borrow's submission go
 * through this app's own local API, same as scripts/agent-borrow.mjs).
 */
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { attemptAgentBorrow, attemptAgentRepay } from "../scripts/lib/agent-borrow-core.mjs";

const APP_URL = process.env.BEACON_APP_URL ?? "http://localhost:3000";

function textResult(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

serveStdio(() => {
  const server = new McpServer(
    { name: "beacon", version: "0.1.0" },
    { capabilities: { tools: {} } }
  );

  server.registerTool(
    "check_price_guard",
    {
      title: "Check Beacon's price guard",
      description:
        "Reads Reflector and RedStone for the given asset, computes their spread and staleness, and returns the real on-chain verdict — the same check guarded_borrow enforces before any borrow, and the same one a malicious or stale frontend can't bypass. Read-only, no secrets needed.",
      inputSchema: z.object({ asset: z.enum(["eth", "btc"]) }),
    },
    async ({ asset }) => {
      const res = await fetch(`${APP_URL}/api/guard/${asset}`);
      const json = await res.json();
      return textResult(json);
    }
  );

  server.registerTool(
    "get_position",
    {
      title: "Get a Beacon smart account's position",
      description:
        "Reads a Stellar smart account's real wallet balances and its open Blend position (collateral, liabilities, supply) directly from chain. Read-only, no secrets needed.",
      inputSchema: z.object({
        smartAccountAddress: z
          .string()
          .describe("The smart account's Stellar contract address (starts with C)."),
      }),
    },
    async ({ smartAccountAddress }) => {
      const res = await fetch(`${APP_URL}/api/positions/${smartAccountAddress}`);
      const json = await res.json();
      return textResult(json);
    }
  );

  server.registerTool(
    "agent_borrow",
    {
      title: "Borrow against collateral, as a delegated agent",
      description:
        "Signs and submits a real guarded-borrow transaction on Stellar testnet, headlessly, using the agent's own Ed25519 key — no browser, no passkey. This tool grants no authority of its own: the holder must have already delegated a context rule to this exact agent key (via Beacon's AgentDelegationPanel), and an on-chain SpendingLimitPolicy — not this tool, not the agent's own behavior — is what enforces the cap. A request over the remaining cap, or one the price guard itself refuses, is rejected on-chain before anything is ever broadcast; there's no hash to point to for a refusal, by design.",
      inputSchema: z.object({
        smartAccountAddress: z.string().describe("The holder's smart account address (C...)."),
        agentSecret: z.string().describe("The agent's own Ed25519 secret key (S...)."),
        borrowRuleId: z.number().int().describe("Context rule ID authorizing the guarded_borrow call."),
        poolRuleId: z.number().int().describe("Context rule ID authorizing the pool call."),
        tokenRuleId: z.number().int().describe("Context rule ID carrying the SpendingLimitPolicy cap."),
        collateralAmountEth: z.string().describe("Decimal amount of ETH to supply as collateral, e.g. \"0.05\"."),
        borrowAmountUsdc: z.string().describe("Decimal amount of mock USDC to borrow, e.g. \"5\"."),
      }),
    },
    async (args) => {
      const result = await attemptAgentBorrow(args);
      return textResult(result);
    }
  );

  server.registerTool(
    "agent_repay",
    {
      title: "Repay debt and/or withdraw collateral, as a delegated agent",
      description:
        "Signs and submits a real repay and/or withdraw-collateral transaction on the private Blend pool, headlessly, using the agent's own Ed25519 key. The symmetric counterpart to agent_borrow: the agent can draw a credit line down and also pay it back, each bounded by its own on-chain SpendingLimitPolicy, not by this tool or the agent's own behavior. Needs a fourth context rule beyond the three agent_borrow uses (a USDC-scoped cap) — granted the same way, via AgentDelegationPanel. A withdrawal that would leave the position undercollateralized is rejected on-chain before anything is broadcast, same as every other refusal in this project.",
      inputSchema: z.object({
        smartAccountAddress: z.string().describe("The holder's smart account address (C...)."),
        agentSecret: z.string().describe("The agent's own Ed25519 secret key (S...)."),
        poolRuleId: z.number().int().describe("Context rule ID authorizing the pool call (same one agent_borrow uses)."),
        usdcRuleId: z.number().int().describe("Context rule ID carrying the repay SpendingLimitPolicy cap."),
        repayAmountUsdc: z.string().optional().describe("Decimal amount of mock USDC to repay, e.g. \"10\". Omit or \"0\" to skip."),
        withdrawAmountCollateral: z.string().optional().describe("Decimal amount of collateral to withdraw, e.g. \"0.05\". Omit or \"0\" to skip."),
        collateralAsset: z.enum(["eth", "btc"]).optional().describe("Which collateral asset to withdraw, if withdrawing. Defaults to eth."),
      }),
    },
    async (args) => {
      const result = await attemptAgentRepay(args);
      return textResult(result);
    }
  );

  return server;
});
