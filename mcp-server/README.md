# Beacon MCP server

Exposes Beacon's guard and agent-delegation mechanism as MCP tools, so
any MCP-compatible AI agent — not just a script a developer runs by
hand — can check the price guard, read a position, or borrow and
repay as a delegated agent, all for real, on Stellar testnet.

## Run it

Requires `pnpm dev` already running in the repo root (or a deployed
instance) — the read tools and `agent_borrow`/`agent_repay`'s
submissions all go through this app's own API (`http://localhost:3000`
by default; override with `BEACON_APP_URL` to point at a deployed
instance instead).

```bash
node mcp-server/index.mjs
```

## Add it to Claude Code

```bash
claude mcp add beacon -- node /absolute/path/to/beacon/mcp-server/index.mjs
```

## Tools

- **`check_price_guard`** — `{ asset: "eth" | "btc" }`. Read-only, no
  secrets. The same spread/staleness check `guarded_borrow` enforces
  on-chain before any borrow.
- **`get_position`** — `{ smartAccountAddress }`. Read-only, no
  secrets. Wallet balances and the open Blend position.
- **`agent_borrow`** — `{ smartAccountAddress, agentSecret,
  borrowRuleId, poolRuleId, tokenRuleId, collateralAmountEth,
  borrowAmountUsdc }`. Signs and submits a real transaction headlessly
  with the agent's own Ed25519 key. Grants no authority of its own —
  the holder must have already delegated a context rule to this exact
  agent key via `AgentDelegationPanel`, and an on-chain
  `SpendingLimitPolicy` is what enforces the cap, not this tool. A
  request over the cap (or one the guard itself refuses) is rejected
  on-chain before anything is broadcast — there is no tx hash for a
  refusal, by design, same as everywhere else in this project.
- **`agent_repay`** — `{ smartAccountAddress, agentSecret, poolRuleId,
  usdcRuleId, repayAmountUsdc?, withdrawAmountCollateral?,
  collateralAsset? }`. The symmetric counterpart: draws a credit line
  down, this pays it back (and/or pulls collateral out), under its own
  separate `SpendingLimitPolicy` cap — needs a fourth context rule
  (`usdcRuleId`) beyond the three `agent_borrow` uses. A withdrawal
  that would leave the position undercollateralized is rejected
  on-chain the same way, before anything is broadcast.

See `README.md`'s "An AI agent can use this directly" section and
`docs/ROADMAP.md` Phase 5 for the full reasoning and live verification
evidence.
