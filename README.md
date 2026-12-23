# Beacon

Borrow against tokenized real-world-asset collateral on Stellar — no seed phrase, no gas, and a price guard enforced on-chain that a modified frontend can't bypass.

Built solo for **Stellar Hacks: Full Orbit** (DoraHacks). Runs on **Stellar testnet** — every balance below is a seeded testnet account, not real money.

**Live demo: [beacon.chizihn.com](https://beacon.chizihn.com)** — connect a wallet, click "Get test collateral," try a real borrow. No setup required.

## The problem

Stellar's tokenized RWA market (treasuries, funds — SAFO, SWEEP, JQQQ, Centrifuge's deJAAA/deJTRSY) is roughly $3–5 billion. Blend's RWA-accepting lending pools hold on the order of $2 million against that base. The mechanism to borrow against an RWA holding already exists — almost nobody uses it. Beacon's bet: that gap is trust and friction, not a missing feature. So it doesn't build another way to borrow against RWA — it builds the thing that might get someone to actually use the one that's already there.

## Features

- **Passkey smart account** — no seed phrase, no browser extension. A sponsoring relayer pays transaction fees, so you never need to hold XLM to borrow against an asset you already have.
- **On-chain price guard** — before any borrow, the contract (not the frontend) reads two independent oracles (Reflector and RedStone), computes spread and staleness, and refuses the borrow if either is out of bounds. The UI shows the live numbers, not just a pass/fail light.
- **Capped, policy-enforced agent delegation** — grant a second, headless key the right to borrow and repay on your behalf, bounded by an on-chain `SpendingLimitPolicy`. Exposed as a real MCP server, so any MCP-compatible AI agent can use it directly. Testable in-browser: the delegation panel has "Borrow as agent," "Repay as agent," and "Test over-cap borrow" buttons — the last one submits a real transaction the contract refuses on-chain.
- **Borrow history** and a **repay/withdraw-collateral** flow — a position opened through the app can also be closed through it.
- **Test-collateral faucet** — mints mock ETH/BTC to a fresh wallet so anyone can try the demo with zero setup.

Who it's for: an RWA holder on Stellar who wants to borrow against that holding without needing XLM for gas, a seed phrase, or blind trust in a price feed — and anyone who wants an AI agent to manage that borrowing for them, within a cap the contract enforces.

## Quick start

```bash
pnpm install
cp .env.local.example .env.local
# Fill in RELAYER_SECRET — a funded Stellar TESTNET secret key:
#   stellar keys generate my-relayer --network testnet --fund
#   stellar keys show my-relayer
# Optional locally: GUARD_ADMIN_SECRET (needed for /faucet and the oracle-attack demo)
pnpm dev
```

Open http://localhost:3000. Every contract address lives in `lib/config.ts`, not env vars. See `AGENTS.md` for the full setup.

## What's real vs. what's a stand-in

- **Real**: the price guard's on-chain spread/staleness check, the guarded-borrow contract's forced re-check, the passkey smart-account flow, the fee-sponsoring relayer, agent delegation (grant/revoke/cap), and OpenZeppelin's real `SpendingLimitPolicy` contract (reused as-is).
- **Real oracle data, testnet collateral**: the borrow flow runs on our own mock ETH/BTC tokens and our own private Blend pool instance, not Blend's shared testnet deployment or real RWA tokens — Blend's shared pools can't be minted into, and a pool's oracle is immutable once set. The mock tokens reuse the real `ETH`/`BTC` symbols so Reflector and RedStone price them exactly like the genuine assets.
- **Real RWA prices, display-only**: `/transparency` reads RedStone's live mainnet feeds for Centrifuge's actual deJAAA/deJTRSY tokens — genuine data, with only one confirmed oracle source for those tokens so far, so no cross-oracle spread there yet. It makes the $2M-vs-$3–5B gap citable, not borrowable. Also surfaces every deployed contract and a live read of the post-quantum account's position, so none of this needs to be taken on the README's word.
- **Not built**: anything beyond the above. No application database (history is a local per-browser log, stated plainly on the page); no production-grade relayer (single funded key, no channel-account parallelism).

## Architecture

- `lib/config.ts` — single source of truth for every contract address and RPC endpoint, testnet and mainnet.
- **Price guard** — reads Reflector + RedStone, computes spread/staleness, returns a verdict.
- **Guarded borrow** — re-checks the guard on-chain, then cross-calls the private Blend pool.
- **Smart account** — `stellar/smart-account-kit` (WebAuthn passkey + Ed25519 agent signers), fees sponsored via `app/api/relayer`. The relayer only signs for Beacon's own known contracts, or a wallet verified by its deployed wasm hash — not an open relay for arbitrary Soroban calls.
- **Agent delegation** — four narrowly-scoped context rules (routing on `guarded_borrow`, routing on the pool, a capped `SpendingLimitPolicy` each on the collateral token and on USDC) instead of one broad rule.
- **Borrow history** (`/history`) — a per-browser log, each entry linking to its real transaction.

## Verifiable on-chain evidence

Every address and hash below is independently checkable on [stellar.expert (testnet)](https://stellar.expert/explorer/testnet). Full list in `evidence/testnet-transactions.md`.

### Contracts

| Contract | Address |
| --- | --- |
| Price guard | `CBJ6R6M6EETTGL7KF36CTCB2LH3R2GK65YAWVVUPRFR2NVMDF3GBQTUL` |
| Guarded borrow | `CCFYS47WM5S746WEQL6HT7G5MMXKLNC6E753Q5JQB73FKV7OZYMSVFRR` |
| Mock ETH (collateral) | `CBTFCKTJG7IU7YFXD7OY6WJNH7MQZC6EOPXZZCRCTWORSHEFW65HNC3D` |
| Mock BTC | `CBGIELR6D23HEGZQVFZBTOS6DPI4GILTKK75523AKJT32X4CJZHFTIHE` |
| Mock USDC (borrowed asset) | `CDGRPC3GEAUDI4HXKFFDZEVDBJNY6MPAYZKC5FIJJCQ545AAL5F2KDAV` |
| Private Blend pool | `CDA7QIX3KL3QRGUPOCBKXBDVL7JLGYVYKM4XLOQEG6FXAE5CXWWSLVN7` |
| Private Blend oracle | `CDK77CBSZ4DHNW52XUVDRH5RC5S4AVH2WP7O3ZCTO5QAQVOBL37HTLEX` |
| OpenZeppelin `SpendingLimitPolicy` (real, audited, reused as-is) | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |
| Reflector oracle | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` |
| RedStone oracle | `CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3` |
| deJAAA feed (mainnet) | `CB3J6JU2L26HUMWPINRCUACGPJPSQPKPHSZLGQ2VV7YCJBFWERECZB7O` |
| deJTRSY feed (mainnet) | `CBOERMDX6PS5QYPBCCTV26JUJIVPQ2MCODQGQFOWVVGFJZLARZCBWTDK` |
| `pq-signer-proof` (post-quantum primitive proof) | `CCPBT4SB3SN73FITHUVMG5A46SNG62TJ2454FIW4Z7HZ5HRPRPPD6K7J` |
| `pq-account` (ML-DSA-only smart account) | `CCO4JCJZOCR7GM23BQMMBHTUIVJKN22OLW35ZZAOQQ7HCZQW3W6YHOBA` |
| `pq-protected` (helper contract for `pq-account`) | `CC5FFNPEZXJLR2XCKM6W3ZVIC7CGV5WHLXSBKTAN6K5IHOIIEIORTMWJ` |

### Key transactions

| What | Tx hash |
| --- | --- |
| Agent-delegated capped borrow, succeeded headlessly (no passkey) | `871727fe12eb06812a9fbcdbb275280498e4a4c2a2e1097cb82943af067fa753` |
| Holder's own direct borrow, real browser + passkey | `d7b8b528b0c289ec9397ce33a15653794c0f3b4ffa29e1b1932b8f81e7c5bdc3` |
| Relayer verified end-to-end against the price guard | `9f9830f25b14356798d085d96b1af78b767be3c0a31ca5871ef6105e3b3d2af6` |
| MCP `agent_borrow` / `agent_repay`, over the real MCP protocol | `bd3b313984c6d7b1da1e5c98f1f0cf6e0df7b6849f414bf58303c00696dc3c35`, `9b21418fd6cb5638d9718dd5ebcf8b2c709001c98f5a887f857183f2e634835b` |
| pq-account authorizing a real `guarded_borrow` (ML-DSA signature only) | `336b085ec637fb141a9074385874d1396400f9143da8d8e8d775d00067f36b52` |
| pq-signer-proof: real ML-DSA-44 signature verified on-chain | `03a3b08114d1dc199135dbcd9b63ef833acfd0a13ffc3016b561f882679f5e62` |

A capped borrow that exceeds its limit, and a deliberately tampered ML-DSA signature, are both refused at simulation — neither produces a tx hash, by design (nothing is ever broadcast). Same for a genuine stale-oracle refusal hit once during development. All documented with full context in `evidence/testnet-transactions.md`.

**Live, one-click proof the guard is real**: the landing page's "Simulate an oracle attack" button doesn't fabricate a bad price — it tightens the guard's real on-chain threshold until today's genuine Reflector/RedStone spread trips it, then restores it. Confirmed live: passed → refused (`reason: "stale"`) → passed again, verified independently afterward via a direct contract call.

**Watch an agent act with nobody clicking anything**: `scripts/agent-autopilot.mjs` loops a capped borrow on its own schedule and stops gracefully once the on-chain cap refuses it. Run it with `/app` open on the same wallet — `PositionPanel` polls every 5s, so the numbers move on screen unattended.

## Staleness and spread thresholds

- **Max spread: 100 bps (1%)** between Reflector and RedStone.
- **Max staleness: 21,600 seconds (6 hours)**, retunable via admin-only `update_thresholds()`.

6 hours is a testnet-infrastructure accommodation, not a production figure — RedStone's testnet feed has been observed stale for an hour or more at a time. A production deployment against a liquid asset should use something far tighter (the original deployment used 1800s / 30 minutes).

## An AI agent can use this directly

Agent delegation is exposed as a real MCP server (`mcp-server/`), not just a script a developer runs by hand:

```bash
node mcp-server/index.mjs                       # requires `pnpm dev` running (or set BEACON_APP_URL)
claude mcp add beacon -- node $(pwd)/mcp-server/index.mjs
```

Four tools: `check_price_guard` and `get_position` are plain reads. `agent_borrow` and `agent_repay` sign and submit real transactions with the agent's own Ed25519 key, but carry no authority of their own — the holder must have already delegated matching context rules, and an on-chain `SpendingLimitPolicy` enforces each cap, not the tool. Verified live over the real MCP protocol; over-cap calls are correctly refused the same way every other over-cap attempt in this project is. See `mcp-server/README.md` for the full tool list.

## A real post-quantum smart account, authorizing a real guarded borrow

Stellar Protocol 30 added native ML-DSA (NIST FIPS 204, post-quantum) signature verification as a Soroban host function, weeks before this hackathon. `smart-account-kit` has no ML-DSA signer type, so this isn't wired into Beacon's main passkey wallet — it's a separate, standalone smart account (`contracts/contracts/pq-account`) implementing Soroban's `CustomAccountInterface`, whose entire authorization is one ML-DSA-44 signature. No passkey, no Ed25519, anywhere in its path.

Verified live, twice: a minimal `require_auth()` call through a helper contract first (proving the signing pipeline), then the real thing — `pq-account`, funded with mock ETH, calling Beacon's actual `guarded_borrow`. Real price-guard check, real Blend collateral supply, real borrow, authorized by nothing but the ML-DSA signature. Confirmed afterward via a live position query: 0.5 ETH posted as collateral, ~50 USDC borrowed.

The signing itself uses `@stellar/stellar-sdk`'s own generic `authorizeEntry()` with a custom signer callback, rather than reimplementing Soroban's auth-hashing from scratch — see `scripts/pq-account-demo.mjs` and `scripts/pq-account-borrow-demo.ts`.

## Known limitations

- **Four passkey prompts to grant a delegation**, not one — each context rule is its own on-chain authorization. A step indicator shows which of the four is in flight.
- **Single relayer key, no channel-account parallelism** — concurrent requests can collide on sequence numbers. Fine at demo traffic, not production-ready.
- **Agent delegation's borrow cap applies to the collateral leg, not the borrowed amount** — Soroban's auth model only lets a signature cap outgoing transfers. The repay cap does apply to the actual repaid amount.
- **Agent-delegated borrowing only supports ETH collateral**, unlike the holder's own borrow and the agent's own repay/withdraw path, both of which support ETH and BTC.

## Hackathon details

Stellar Hacks: Full Orbit, DoraHacks. No required theme/tech. Submissions open 2026-12-14, deadline 2026-12-29. Solo entry.

## License

MIT — see [`LICENSE`](LICENSE).
