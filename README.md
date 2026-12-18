# Beacon

Borrow against tokenized real-world-asset collateral on Stellar — no
seed phrase, no gas, and a price guard enforced on-chain, where a
modified frontend can't skip it.

Built for **Stellar Hacks: Full Orbit** (DoraHacks). Runs on
**Stellar testnet** — nothing here implies real money or real users;
every balance in this README is a seeded testnet account.

**Live demo: [beacon.chizihn.com](https://beacon.chizihn.com)** — connect
a wallet and click "Get test collateral" to try a real borrow with no
setup.

## The problem

Stellar's tokenized RWA market (treasuries, funds — SAFO, SWEEP,
JQQQ, Centrifuge's deJAAA/deJTRSY, etc.) is roughly $3-5 billion.
Almost none of it is used in DeFi: Blend's RWA-accepting pools hold
on the order of **$2 million** against that base. Borrowing against
an RWA holding on Blend already works technically — almost nobody
does it. Beacon's bet is that the gap is trust and friction, not a
missing mechanism, so it doesn't build another way to borrow against
RWA (that exists already) — it builds the thing that might actually
get someone to use the one that's there.

## Features

- **Passkey smart account** — no seed phrase, no browser extension. A
  sponsoring relayer pays transaction fees, so you never need to hold
  XLM just to borrow against an asset you already have.
- **On-chain price guard** — before any borrow, the contract itself
  (not just the frontend) reads two independent oracles (Reflector
  and RedStone) for the collateral asset, computes their spread and
  staleness, and refuses the borrow if either is out of bounds. The
  UI shows the live numbers — spread in bps, each source's age — not
  just a pass/fail light.
- **Capped, policy-enforced agent delegation** — grant a second,
  headless key the narrow right to borrow and repay on your behalf,
  bounded by an on-chain `SpendingLimitPolicy`, not a client-side
  allowance. Exposed as a real MCP server, so any MCP-compatible AI
  agent can use it directly (see [below](#an-ai-agent-can-use-this-directly)).
  Test it directly in the browser, no cloning or local scripts
  needed: once delegated, `AgentDelegationPanel` has its own "Borrow
  as agent," "Repay as agent," and "Test over-cap borrow" buttons —
  the last one signs with the agent's own key and submits a real
  transaction that the cap refuses on-chain, the single clearest
  proof this is actually enforced and not just displayed.
- **Borrow history** and a **repay/withdraw-collateral** flow, so a
  position opened through the app can also be closed through it.
- **A test-collateral faucet** — a brand-new wallet on the live site
  has nothing to borrow against; "Get test collateral" mints mock
  ETH/BTC directly to it, one mint per address.

Who it's for: an RWA holder on Stellar who wants to borrow against
that holding without (a) needing XLM for gas, (b) managing a seed
phrase, or (c) trusting a number they can't see the sourcing for. And
anyone who wants an agent to manage that borrowing on their behalf,
within a cap they set and the contract enforces.

## Quick start

```bash
pnpm install
cp .env.local.example .env.local
# Fill in RELAYER_SECRET — a funded Stellar TESTNET secret key:
#   stellar keys generate my-relayer --network testnet --fund
#   stellar keys show my-relayer
# Throwaway testnet account only. Never put a mainnet key here.
#
# Optional for relayer-only runs, required locally for `/faucet`,
# `/api/demo/oracle-attack`, and automatic private-oracle refreshes:
#   GUARD_ADMIN_SECRET=<beacon-blend-admin secret>
pnpm dev
```

Open http://localhost:3000. One command starts the whole demo —
`pnpm dev`. Every contract/network address is a deployment fact, not
environment config, so it lives in `lib/config.ts`, not `.env`. See
`AGENTS.md` for the same steps plus the full env var list.

## What's real vs. what's a stand-in

Said plainly, per this project's own ground rules — an honest
work-in-progress beats a polished-looking mystery, and anything a
judge can't independently confirm doesn't count as done anyway.

- **Real**: the price-guard contract's on-chain spread/staleness
  logic, the guarded-borrow contract's forced re-check (never trusts
  a prior frontend read), the passkey smart-account flow, the
  fee-sponsoring relayer, the agent-delegation grant/revoke/cap
  mechanism, and OpenZeppelin's real, audited `SpendingLimitPolicy`
  contract (reused as-is, not reimplemented).
- **Real oracle data, testnet collateral**: the guarded-borrow demo
  flow runs against **our own mock ETH/BTC tokens** (we hold the
  issuer key) and **our own private Blend pool instance** — not
  Blend's shared testnet deployment, and not real RWA tokens. This
  was a discovered, not assumed, constraint: Blend's shared testnet
  pools can't be minted into by us, and a Blend pool's oracle can't
  be changed after creation, so a private instance was the only way
  to get a pool that both (a) we can fund with collateral and (b) is
  wired to oracle feeds that actually price our mock assets. The mock
  tokens deliberately reuse the real `ETH`/`BTC` symbols so Reflector
  and RedStone — which both key crypto prices by symbol, not contract
  address — price them exactly like the genuine assets.
- **Real RWA prices, display-only**: the `/transparency` page reads
  RedStone's real, live mainnet feeds for Centrifuge's actual
  deJAAA/deJTRSY tokens directly — genuine data, but currently only
  one confirmed oracle source for those two specific tokens on
  mainnet, so there's no real cross-oracle spread to show there yet.
  It exists to make the $2M-vs-$3-5B utilization gap citable and
  checkable, not to let you borrow against it. The same page's
  `VerifiableProofPanel` also surfaces the evidence judges would
  otherwise have to dig out of this README or a CLI: a live read of
  `pq-account`'s real Blend position, a stellar.expert link for every
  deployed contract, and the full MCP tool list — so none of it needs
  to be taken on the README's word alone.
- **Not built**: anything beyond the above. No application database
  (borrow history is a local, per-browser log — the chain itself is
  the real record, which `/history` says plainly on the page); no
  production-grade relayer (single funded key, no channel-account
  parallelism — fine at hackathon-demo traffic, not production
  infrastructure).

## Architecture

- `lib/config.ts` — single source of truth for every contract
  address and RPC endpoint this project uses, testnet and mainnet
  both, since the transparency page reads mainnet while everything
  else runs on testnet.
- Price guard (`priceGuard` below) — reads Reflector + RedStone,
  computes spread/staleness, returns a verdict plus the raw readings.
- Guarded borrow (`guardedBorrow` below) — re-checks the guard
  on-chain, then cross-calls into the private Blend pool's borrow.
- Smart account — `stellar/smart-account-kit` (WebAuthn passkey +
  Ed25519 agent signers), fees sponsored via `app/api/relayer`. The
  relayer only signs for Beacon's own known contracts, or a wallet
  verified by its real deployed wasm hash (not just its address
  shape) — without that check, a publicly fee-sponsoring endpoint
  would sign and pay for *any* syntactically valid Soroban call a
  client posted, targeting anything.
- Agent delegation — `kit.rules.add()` creates four narrowly-scoped
  context rules (routing permission on `guarded_borrow`, routing
  permission on the pool, and a capped `SpendingLimitPolicy` each on
  the collateral token and on USDC) rather than one broad rule, so
  the agent's authority never exceeds exactly what it needs — it can
  draw a credit line down and pay it back, each capped separately.
- Borrow history (`/history`) — a per-browser log, not a database
  (this project deliberately has none). Each borrow's guard verdict is
  captured live at the moment of the action, since the guard's own
  `check()` is a pure read never recorded on-chain; every row still
  links to its real transaction as the actual record.

## Verifiable on-chain evidence

Everything below is a real testnet address or a real, independently
checkable transaction hash — not asserted from this README's word
alone. Look any of them up on
[stellar.expert (testnet)](https://stellar.expert/explorer/testnet)
or via `stellar contract invoke`.

### Contracts (Stellar testnet unless noted)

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
| Reflector oracle (read by the guard) | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` |
| RedStone oracle (read by the guard) | `CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3` |
| deJAAA feed (mainnet, transparency page) | `CB3J6JU2L26HUMWPINRCUACGPJPSQPKPHSZLGQ2VV7YCJBFWERECZB7O` |
| deJTRSY feed (mainnet, transparency page) | `CBOERMDX6PS5QYPBCCTV26JUJIVPQ2MCODQGQFOWVVGFJZLARZCBWTDK` |
| `pq-signer-proof` (post-quantum primitive proof) | `CCPBT4SB3SN73FITHUVMG5A46SNG62TJ2454FIW4Z7HZ5HRPRPPD6K7J` |
| `pq-account` (ML-DSA-only smart account) | `CCO4JCJZOCR7GM23BQMMBHTUIVJKN22OLW35ZZAOQQ7HCZQW3W6YHOBA` |
| `pq-protected` (helper contract for `pq-account`) | `CC5FFNPEZXJLR2XCKM6W3ZVIC7CGV5WHLXSBKTAN6K5IHOIIEIORTMWJ` |

Full list, including abandoned earlier deployments kept for
transparency rather than hidden, in `lib/config.ts`.

### Real transaction hashes (Stellar testnet)

All submitted and confirmed via the project's own relayer
(`GADVAZMUQSVS4YB3H6VG3WP5VXXCFGZLVBSPSI5NVYZSGEHNEBP2KTBC` —
[full history](https://stellar.expert/explorer/testnet/account/GADVAZMUQSVS4YB3H6VG3WP5VXXCFGZLVBSPSI5NVYZSGEHNEBP2KTBC)).
The highlights below are a curated subset — every real tx hash from
this build, not just these, is in
[`evidence/testnet-transactions.md`](evidence/testnet-transactions.md).

- **Agent-delegated, capped borrow — succeeded, headlessly, no
  passkey involved**: `871727fe12eb06812a9fbcdbb275280498e4a4c2a2e1097cb82943af067fa753`.
  An Ed25519-keyed agent — holding no passkey, no browser — supplied
  0.1 ETH as collateral and borrowed against it, entirely within a
  0.2 ETH cap the holder set and the chain enforces.
- **Delegation grant (the three scoped context rules)**:
  `bc1ff30348cb2ba153e0426051d36e99658f7504511f4df137f989a82b6bc76d`
  (routing permission on guarded-borrow),
  `620f1ad6520c1bfa7d39e1b1233dd5231ade53b624094260eb6f6eac5bcc982f`
  (routing permission on the pool),
  `1b2a4aa3ac493ffc24662a86e42b90c7a8da463fbaac6325a9995c6f573b02fd`
  (the capped `SpendingLimitPolicy` rule on the collateral token —
  the one that actually enforces the limit).
- **Relayer, verified end-to-end against the real price-guard
  contract**: `9f9830f25b14356798d085d96b1af78b767be3c0a31ca5871ef6105e3b3d2af6`.
- **Holder's own direct borrow, through the real browser UI with a
  real passkey signature** (not the agent, not a CLI script):
  `d7b8b528b0c289ec9397ce33a15653794c0f3b4ffa29e1b1932b8f81e7c5bdc3`
  — 0.5 ETH supplied as collateral, 100 USDC borrowed. This path
  initially failed with `Error(WasmVm, InvalidAction)`: the smart
  account's generic `execute()` proxy forwards target-contract
  arguments as opaque, spec-less values, so the SDK's generic
  `nativeToScVal` mis-encoded both the asset enum (as a map instead
  of the contract's real tag-vector shape) and the holder's address
  (as a string instead of an `Address`) — confirmed by reading the
  SDK's own conversion source, not guessed. Fixed by pre-building
  each `ScVal` explicitly in `BorrowPanel.tsx` instead of relying on
  that generic conversion.

**Simulate an oracle attack, live, on the landing page, no wallet
needed**: the homepage has a one-click "Simulate an oracle attack"
button (`components/OracleAttackDemo.tsx` →
`/api/demo/oracle-attack`). It doesn't fabricate a bad price — that
would make the demo itself the thing you'd have to trust. It
tightens the guard's real admin-only threshold low enough that
today's genuine Reflector/RedStone spread trips it, using the exact
same live on-chain readings the whole app always reads, then restores
the real threshold immediately after (server-side, in a `finally`, so
an error mid-sequence can't leave the shared contract stuck tightened
for anyone else). Confirmed live: before — passed, 8 bps; tightened —
refused, `reason: "stale"`; restored — passed again, 8 bps, verified
independently afterward by calling `check(Eth)` directly. This is the
guard's entire reason to exist, provable in one click instead of read
about in a paragraph.

**Watch the agent act on its own**: `scripts/agent-autopilot.mjs`
loops the same borrow on its own schedule — nobody runs anything per
attempt — and stops gracefully once the on-chain cap refuses it,
distinguishing that from a real error. Run it with `/app` open in a
browser on the same wallet: `PositionPanel` polls every 5 seconds, so
the numbers move on screen with no manual refresh while the terminal
prints real tx hashes, nobody having clicked anything. That's the
actual point of agent delegation — not convenience for a human who
could just click Borrow, but letting something *other than* a human
act, under a ceiling the contract enforces rather than one it merely
displays. Beacon's cap is enforced by OpenZeppelin's real
`SpendingLimitPolicy` contract, on-chain, every time — not a setting
a modified frontend, or the agent itself, could ignore.

**A borrow that exceeds the agent's cap has no tx hash, by design**:
immediately after the successful 0.1 ETH borrow above, the same agent
tried to move 0.3 more ETH (0.4 ETH cumulative against its 0.2 ETH
cap). It was rejected at Soroban simulation —
`Error(Auth, InvalidAction)` — before ever reaching submission, so
nothing was ever broadcast to record a hash for. That's the price
guard's own refusal path doing exactly what it's for: catching this
client-side, before a signature is even requested, not after the
fact. The holder's on-chain position before and after that attempt
is byte-identical, confirmed by reading it back directly.

### A genuine, unstaged guard refusal

While first wiring the guarded-borrow contract to live oracles, a
real borrow attempt failed with the contract's own `GuardCheckFailed`
error — not a staged test. Reflector's reading was fresh; RedStone's
testnet feed reported a price timestamp roughly 56 minutes old, past
the 1800-second staleness threshold in place at the time. Checked the
same feed again a minute later — identical timestamp, confirming the
feed had genuinely stalled, not momentarily lagged. The threshold was
then raised to 6 hours specifically as a **testnet-infrastructure
accommodation** (see below) and the same call succeeded once the feed
was back within bounds. Like the capped-borrow rejection above, a
guard refusal happens at simulation — it has no tx hash, only the
RPC diagnostic trace, which anyone can reproduce by calling
`check(Eth)` on the price-guard contract and RedStone's feed directly.

## Staleness and spread thresholds

The price guard is deployed with:

- **Max spread: 100 bps (1%)** between Reflector and RedStone's
  readings for the same asset.
- **Max staleness: 21,600 seconds (6 hours)**, set via an admin-only
  `update_thresholds()` added specifically so retuning this number
  never needs a redeploy again.

The 6-hour staleness number is explicitly **not** a production
figure — it exists because RedStone's testnet feed was observed
going stale for an hour or more at a time in practice (see the
incident above), which a tighter, production-appropriate threshold
(the original deployment used 1800s / 30 minutes, tuned for a liquid
crypto pair) would reject constantly on testnet for reasons that have
nothing to do with the actual collateral risk being guarded against.
A production deployment against a genuinely liquid asset should use
something far tighter than 6 hours. Said here, in `lib/config.ts`,
and in `docs/RESEARCH.md` so this doesn't get mistaken for the real
number later.

## An AI agent can use this directly

Beacon's agent-delegation mechanism isn't a demo script you run by
hand — it's exposed as a real MCP server (`mcp-server/`), so any
MCP-compatible AI agent can call it directly:

```bash
node mcp-server/index.mjs                       # requires `pnpm dev` running (or set BEACON_APP_URL)
claude mcp add beacon -- node $(pwd)/mcp-server/index.mjs   # or wire it into Claude Code
```

Four tools: `check_price_guard` and `get_position` are plain reads (no
secrets). `agent_borrow` and `agent_repay` sign and submit real
transactions headlessly with the agent's own Ed25519 key — but grant
the calling agent no authority of its own. The holder must have
already delegated the matching context rules to that exact agent key,
and an on-chain `SpendingLimitPolicy` per direction — not the tool,
not the agent's own behavior — is what enforces each cap: `agent_borrow`
can draw a credit line down, `agent_repay` can pay it back (and pull
collateral back out), each bounded separately. Verified live over the
real MCP protocol (a hand-rolled JSON-RPC stdio test, not just a
successful boot): within-cap calls succeeded for real on both tools
(`bd3b313984c6d7b1da1e5c98f1f0cf6e0df7b6849f414bf58303c00696dc3c35`,
`9b21418fd6cb5638d9718dd5ebcf8b2c709001c98f5a887f857183f2e634835b`),
and over-cap calls were correctly refused with the same
`Error(Auth, InvalidAction)` every other over-cap attempt in this
project has hit. See `mcp-server/README.md` for the full tool list.

This is the actual point of agent delegation, not a convenience for a
human who could just click Borrow: letting something *other than* a
human — any AI agent, not a custom script this project wrote — draw
down and pay back a credit line, each under a ceiling the contract
enforces rather than one it merely displays.

## Known limitations

- **Four passkey prompts to grant a delegation**, not one — a fourth
  joined once the agent could also repay (symmetric to the borrow
  cap). Each context rule is its own distinct on-chain authorization
  and needs its own signature — bundling them into one transaction
  wouldn't reduce that. A single `Default`-type rule *could* collapse
  the non-capped routing rules into fewer prompts, but it would also
  widen the agent's authority to call *any* contract through the
  account, not just the ones it needs (there's no "these specific
  contracts" rule type) — kept granular deliberately, since the
  project's whole premise is narrow, visible, enforced trust, not
  convenience. A step indicator now shows which of the four prompts
  is in flight, at least, so the holder isn't guessing how much
  further a prompt-after-prompt sequence goes.
- **Single relayer key, no channel-account parallelism** — concurrent
  requests can collide on sequence numbers. Fine at demo traffic, not
  production-ready.
- **Agent delegation's borrow cap applies to the collateral leg, not
  the borrowed amount** — Soroban's auth model only lets a signature
  cap *outgoing* transfers, and supplying collateral is the leg that
  actually leaves the account under the agent's control. The repay cap
  does apply to the actual repaid amount, since repaying is itself an
  outgoing USDC transfer.
- **Agent-delegated borrowing only supports ETH collateral**
  (`attemptAgentBorrow` in `scripts/lib/agent-borrow-core.mjs`
  hardcodes `collateral: Eth`), unlike the holder's own `BorrowPanel`
  and the agent's own repay/withdraw path, both of which support ETH
  and BTC. Not wired up, not a hidden guard refusing it.

## A real post-quantum smart account, authorizing a real guarded borrow

Stellar's Protocol 30 ("Bell") added native ML-DSA (NIST FIPS 204,
post-quantum) signature verification as a Soroban host function in
November 2026 — weeks before this hackathon. Confirmed testnet
availability directly (`protocolVersion: 30` on both networks) rather
than assuming it, and found that `smart-account-kit` — the library
Beacon's actual passkey wallet is built on, at its latest published
version — has no ML-DSA signer type at all, so there was no way to
add it as a signer option on that wallet without writing a new
account-contract implementation from scratch.

Started with the smaller, honest version: a standalone contract
(`contracts/contracts/pq-signer-proof`) proving the primitive itself
genuinely works on testnet, with a real ML-DSA-44 keypair and
signature from `@noble/post-quantum`, an audited, maintained
implementation, not fabricated test data
(tx `03a3b08114d1dc199135dbcd9b63ef833acfd0a13ffc3016b561f882679f5e62`,
deployed at `CCPBT4SB3SN73FITHUVMG5A46SNG62TJ2454FIW4Z7HZ5HRPRPPD6K7J`).

That de-risked the primitive; the real ask was further than that — a
genuine smart account whose *entire* authorization is this signature,
actually authorizing Beacon's real guarded-borrow flow, not a toy
call. Built that: `contracts/contracts/pq-account` implements
Soroban's real `CustomAccountInterface` trait (the same official
pattern soroban-sdk's own docs demonstrate), storing one ML-DSA-44
public key and verifying every authorization against it in
`__check_auth` — no passkey, no Ed25519, no fallback signer anywhere
in this account's path. Deployed at
`CCO4JCJZOCR7GM23BQMMBHTUIVJKN22OLW35ZZAOQQ7HCZQW3W6YHOBA`.

The one genuinely open question was signing: `smart-account-kit` has
no idea this account type exists, so its helpers couldn't be used.
Solved it without reimplementing Soroban's auth-hashing from scratch,
by driving `@stellar/stellar-sdk`'s own generic, already-exported
`authorizeEntry()` with a custom signer callback that returns a raw
ML-DSA signature `ScVal` directly (`scripts/pq-account-demo.mjs`,
`scripts/pq-account-borrow-demo.ts`) — confirmed by reading that
function's real source, not assumed to exist.

Verified live, twice:
- A minimal `require_auth()` call through a separate helper contract
  (`contracts/contracts/pq-protected`), matching soroban-sdk's own
  doc example almost exactly — proving the signing pipeline itself
  first, before risking it against the real flow
  (tx `f115f8203dd760584642a6435bcaa143c20e92fc3414b6be4e5c66f6de9560d4`).
  A deliberately tampered signature is correctly refused at
  simulation (`Error(Auth, InvalidAction)`), no tx hash.
- The real thing: `pq-account`, funded with 0.5 mock ETH
  (tx `86c281714b89792c43993be671e9d90c357fec9e1a44d52e74240b408a124c50`),
  calling Beacon's actual `guarded_borrow` — real price-guard check,
  real Blend collateral supply, real borrow — authorized by nothing
  but the ML-DSA signature
  (tx `336b085ec637fb141a9074385874d1396400f9143da8d8e8d775d00067f36b52`).
  Confirmed afterward via the live position query, not just the
  success status: 0.5 ETH posted as Blend collateral, ~50 USDC
  borrowed against it.

Said plainly: this is a separate account, proving the mechanism
end-to-end against the real product flow — it is not a swap-in
replacement for Beacon's actual passkey wallet, which still signs
with a passkey and Ed25519 agent keys for its real users. Making
ML-DSA an option *on* that wallet would mean rewriting its account
contract and losing `smart-account-kit`'s relayer/policy tooling
entirely — a bigger undertaking than this hackathon's timeline could
responsibly take on, said honestly rather than implied otherwise.

## Hackathon details

Stellar Hacks: Full Orbit, DoraHacks. No required theme/tech.
Submissions open 2026-12-14, deadline 2026-12-29. Solo entry.

## License

MIT — see [`LICENSE`](LICENSE).
