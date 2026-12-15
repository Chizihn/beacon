<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Beacon — setup and run

Stellar testnet. Hackathon submission (Stellar Hacks: Full Orbit,
deadline 2026-12-29) — all seven roadmap phases done; one remaining
gap is noted in `docs/ROADMAP.md` (the holder's own direct borrow via
`BorrowPanel` hasn't been click-tested through a real browser passkey
yet — the agent-delegated path has, and the same underlying
build/sign/submit pipeline is independently proven elsewhere). See
`README.md` for the pitch and real on-chain evidence, and
`docs/` (gitignored, local planning only) for the full plan and the
research behind each decision.

1. `pnpm install`
2. Copy `.env.local.example` to `.env.local` and fill in
   `RELAYER_SECRET` — a funded Stellar **testnet** secret key:
   ```
   stellar keys generate my-relayer --network testnet --fund
   stellar keys show my-relayer
   ```
   Throwaway testnet account only — never put a mainnet key here.
   `NEXT_PUBLIC_RELAYER_URL` already defaults to `/api/relayer`
   (same-origin, no further setup needed).
3. `pnpm dev`, then open http://localhost:3000 — this is the one
   command that starts the whole demo.

Every contract address and network endpoint (testnet and mainnet
both — the transparency page reads mainnet while everything else
runs on testnet) lives in `lib/config.ts`, not env vars — they're
deployment facts, not per-environment config.

What works, fully verified live on testnet (not just written and
assumed correct — see `docs/RESEARCH.md` for how each was checked):
passkey smart-account creation/connection via `smart-account-kit`
(`stellar/smart-account-kit`, v0.11.1 — flagged by its own README as
unaudited integration software, said here plainly); the fee-sponsored
relayer; the on-chain price guard (Reflector + RedStone spread and
staleness check, including one genuine, unstaged refusal — see
`README.md`); the guarded-borrow contract against a private Blend
pool instance; and agent delegation (three scoped context rules, a
real OpenZeppelin `SpendingLimitPolicy` cap, a headless Ed25519 agent
successfully borrowing within its cap and correctly blocked above
it).

Scripts:

- `scripts/agent-borrow.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [collateralEth] [borrowUsdc]`
  — the headless agent-side borrow, run outside the browser (the
  grant itself is holder-side and needs a real passkey through the
  browser; this script is how the delegated side gets tested without
  one).
- `scripts/agent-autopilot.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [tickCollateralEth=0.05] [tickBorrowUsdc=5] [intervalSeconds=15] [maxTicks]`
  — the same borrow, looped on its own schedule, for watching the
  agent act with nobody running anything per attempt (the actual
  point of delegation — a human isn't there to click Borrow each
  time). Stops gracefully once the on-chain cap or guard refuses it,
  distinguishing that from a real error. Open `/app` in a browser on
  the same wallet while this runs — `PositionPanel` polls every 5s and
  the numbers move on their own, with no manual refresh.

MCP server (`mcp-server/`): exposes `check_price_guard`,
`get_position`, and `agent_borrow` as real MCP tools, so an AI agent
can call them directly instead of a developer running a script by
hand. `node mcp-server/index.mjs` (needs `pnpm dev` already running),
or `claude mcp add beacon -- node /absolute/path/to/mcp-server/index.mjs`
to wire it into Claude Code. See `mcp-server/README.md` and
`README.md`'s "An AI agent can use this directly" section.
