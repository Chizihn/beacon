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
deadline 2026-12-29) — all seven roadmap phases done and verified
live, plus post-MVP additions (an MCP server, repay/withdraw for both
the holder and the agent, a live oracle-attack demo, a real ML-DSA
smart account, and a test-collateral faucet so a fresh wallet on the
live site can actually try borrowing). See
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
   (same-origin, no further setup needed). Also fill in
   `GUARD_ADMIN_SECRET` (`stellar keys show beacon-blend-admin`, or
   generate your own and set it as that contract's admin) — needed
   for the "simulate an oracle attack" demo and the `/api/faucet`
   test-collateral button; both build/sign/submit directly via
   `@stellar/stellar-sdk` now, not a locally-configured CLI identity.
3. `pnpm dev`, then open http://localhost:3000 — this is the one
   command that starts the whole demo.

**The private pool's oracle refreshes itself — two layers, no
self-updating feed of its own.** Unlike Reflector/RedStone, `CDK77...`
(the private Blend pool's internal oracle) only ever has the price it
was last pushed, so it goes stale with pure elapsed time — it already
did once this session, ~27 hours in, and Blend's own pool rejects any
borrow on a stale internal price (`PoolError::InvalidPrice = 1210`),
independent of whether the price guard itself passes. Two
independent mechanisms keep it fresh now, via `lib/stellar/blendOracle.ts`:

1. **Request-triggered**: every call to `/api/guard/[asset]` (the
   guard panel, the transparency page, any guard read) piggybacks
   `ensureBlendOracleFresh()` — if the oracle is more than
   `DEFAULT_MAX_AGE_SECS` (12h) old, it pushes a fresh `set_price`
   before responding, well inside Blend's ~24-27h hard cutoff.
2. **Traffic-independent**: `.github/workflows/refresh-oracle.yml`
   pings `GET /api/cron/refresh-oracle` every 6 hours regardless of
   whether anyone visits the site, so a judge's first visit — whenever
   in the submission window it happens — never lands on a stale pool
   just because nobody else looked at it for a day.

**Both require `GUARD_ADMIN_SECRET` to actually be set as a real
environment variable on the deployed site** (Vercel project settings,
not just `.env.local`) — without it, `ensureBlendOracleFresh()`
no-ops with `reason: "missing_secret"` instead of throwing, so this
fails silently rather than loudly. Check it's set before relying on
either mechanism. If `CRON_SECRET` is also set there, add the same
value as a `CRON_SECRET` repo secret in GitHub so the scheduled
workflow's bearer header matches; if `CRON_SECRET` isn't set on the
deployed site at all, the endpoint accepts any request so the
workflow needs no secret either.

**Manual fallback**, if you need to force a refresh directly (debugging,
or confirming the automation actually ran) — check first:

```
stellar contract invoke --id CDK77CBSZ4DHNW52XUVDRH5RC5S4AVH2WP7O3ZCTO5QAQVOBL37HTLEX \
  --source-account beacon-dev-deployer --network testnet --send=no \
  -- last_timestamp
```

Compare against the current time; if it's more than a few hours old,
push a fresh one (admin is `beacon-blend-admin`, not the relayer's own
key — confirmed live, not assumed, after `beacon-dev-deployer` was
refused with "Missing signing key" for this exact call):

```
stellar contract invoke --id CDK77CBSZ4DHNW52XUVDRH5RC5S4AVH2WP7O3ZCTO5QAQVOBL37HTLEX \
  --source-account beacon-blend-admin --network testnet \
  -- set_price --prices '["14500000000","468000000000","10000000"]' --timestamp $(date +%s)
```

Prices are ETH/BTC/USDC in that order (`assets()`'s real, confirmed
order), at 7 decimals (`decimals()`'s real, confirmed value) —
roughly $1450, $46800, $1.00. Exact numbers don't matter for the
demo; freshness does. Or just hit the cron endpoint directly:
`curl -X POST https://beacon.chizihn.com/api/cron/refresh-oracle` (POST
refreshes unconditionally; GET only refreshes if actually stale).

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
pool instance; repay and collateral withdrawal (`RepayPanel`, its own
route at `/app/repay`); and agent delegation (four scoped context
rules, real OpenZeppelin `SpendingLimitPolicy` caps on both the
borrow side and the repay side, a headless Ed25519 agent successfully
borrowing and repaying within its caps and correctly blocked above
either). The relayer (`lib/relayer.ts`) only signs for Beacon's own
known contracts or a wallet verified by its real deployed wasm hash —
not an open relay for arbitrary Soroban calls, which it would
otherwise be. `AgentDelegationPanel` also has its own in-browser agent
tester (`lib/stellar/agentTester.ts`) — "Borrow as agent," "Repay as
agent," and "Test over-cap borrow" buttons that sign with the agent's
real Ed25519 key and submit through the relayer, the same path as
`scripts/agent-borrow.mjs` and the MCP server — so the capped-borrow
and over-cap-refusal story can be demoed live in the browser, without
cloning the repo or running a script.

Scripts:

- `scripts/agent-borrow.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [collateralEth] [borrowUsdc]`
  — the headless agent-side borrow, run outside the browser (the
  grant itself is holder-side and needs a real passkey through the
  browser; this script is how the delegated side gets tested without
  one).
- `scripts/agent-repay.mjs <smartAccountAddress> <agentSecret> <poolRuleId> <usdcRuleId> [repayUsdc] [withdrawCollateral] [collateralAsset=eth]`
  — the symmetric counterpart: headless agent-side repay and/or
  collateral withdrawal. Needs the fourth context rule (the USDC
  repay cap) granted alongside the other three.
- `scripts/agent-autopilot.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [tickCollateralEth=0.05] [tickBorrowUsdc=5] [intervalSeconds=15] [maxTicks]`
  — the same borrow, looped on its own schedule, for watching the
  agent act with nobody running anything per attempt (the actual
  point of delegation — a human isn't there to click Borrow each
  time). Stops gracefully once the on-chain cap or guard refuses it,
  distinguishing that from a real error. Open `/app` in a browser on
  the same wallet while this runs — `PositionPanel` polls every 5s and
  the numbers move on their own, with no manual refresh.

MCP server (`mcp-server/`): exposes `check_price_guard`,
`get_position`, `agent_borrow`, and `agent_repay` as real MCP tools,
so an AI agent can call them directly instead of a developer running
a script by hand. `node mcp-server/index.mjs` (needs `pnpm dev`
already running), or
`claude mcp add beacon -- node /absolute/path/to/mcp-server/index.mjs`
to wire it into Claude Code. See `mcp-server/README.md` and
`README.md`'s "An AI agent can use this directly" section.

`contracts/contracts/pq-signer-proof`: a standalone contract proving
Stellar's new ML-DSA (post-quantum) host function works on testnet.
`cargo test` inside that crate re-runs the two unit tests (real
signature verifies, a tampered one panics) against the real FIPS 204
test vectors in `src/test.rs`.

`contracts/contracts/pq-account` + `contracts/contracts/pq-protected`:
a real Soroban `CustomAccountInterface` account whose entire
authorization is one ML-DSA-44 signature, actually authorizing
Beacon's real `guarded_borrow` call — not just the primitive proof
above (see `README.md`'s dedicated section). `pq-account`'s own
`cargo test` only checks construction/storage; `Hash<32>` (the type
`__check_auth` receives) can't be constructed outside soroban-sdk's
own crate, so the real auth path is verified live instead:
- `node scripts/pq-account-demo.mjs [valid|tampered]` — a minimal
  `require_auth()` call through `pq-protected`, proving the signing
  pipeline itself.
- `node scripts/pq-account-borrow-demo.ts` — the real thing: builds,
  ML-DSA-signs (via `@stellar/stellar-sdk`'s own generic
  `authorizeEntry()` with a custom signer callback — no
  smart-account-kit support for this account type), and submits a
  real `guarded_borrow` call for `pq-account`. Needs `beacon-dev-deployer`
  configured as a `stellar keys` identity (pays the fee; the account
  itself holds no XLM) and `pq-account` already funded with mock ETH
  collateral.

Dev-only preview page, not linked from the real product:
`/dev/dialog-preview` — triggers `TransactionResultDialog` and
`AgentDelegationPanel`'s step indicator with realistic sample data, no
wallet or real transaction needed. Use it to check either one's
layout directly after a UI change instead of running a transaction
each time.
