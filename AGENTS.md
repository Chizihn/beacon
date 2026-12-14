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

Stellar testnet. Status: in progress, hackathon submission — see
`docs/` (gitignored, local planning only) for the full plan and the
research behind each decision.

1. `pnpm install`
2. Copy `.env.local.example` to `.env.local`. Defaults work as-is for
   Stellar testnet RPC/passphrase; `NEXT_PUBLIC_RELAYER_URL` is
   intentionally unset until the fee-sponsoring relayer is built.
3. `pnpm dev`, then open http://localhost:3000

What works right now: creating or connecting a passkey-backed smart
account on Stellar testnet (no seed phrase), via `smart-account-kit`
(`stellar/smart-account-kit`, v0.11.1 — flagged by its own README as
unaudited integration software; said here plainly, not glossed over).

What's not built yet: the fee-sponsoring relayer (transactions aren't
gasless yet), the price-guard contract, the guarded-borrow contract,
and the private Blend instance the borrow flow runs against (see
`docs/SCOPE.md` for why a private instance, not Blend's shared
testnet deployment).
