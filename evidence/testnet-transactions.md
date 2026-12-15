# Testnet transactions

Every real, independently-verifiable Stellar testnet transaction from
this build, pulled directly from Horizon (not hand-copied from notes)
by the two accounts that submitted them. `README.md`'s evidence
section quotes a curated handful with full context; this file is the
complete list, so nothing is cherry-picked. Open any hash at
`https://stellar.expert/explorer/testnet/tx/<hash>` to verify it
yourself.

## Account roles

- **`GADVAZMUQSVS4YB3H6VG3WP5VXXCFGZLVBSPSI5NVYZSGEHNEBP2KTBC`**
  ([full history](https://stellar.expert/explorer/testnet/account/GADVAZMUQSVS4YB3H6VG3WP5VXXCFGZLVBSPSI5NVYZSGEHNEBP2KTBC)) —
  the project's relayer (and, earlier in the build, the deployer for
  the price guard, guarded-borrow, and mock-token contracts; the same
  funded key was reused for both roles). Submits every fee-sponsored
  transaction the frontend and the agent scripts send.
- **`GAXGGOGYOKXY4I4GLDJYUCN4T4SCFODJZEYL4JEMWVC6XK42GAE57AT5`**
  ([full history](https://stellar.expert/explorer/testnet/account/GAXGGOGYOKXY4I4GLDJYUCN4T4SCFODJZEYL4JEMWVC6XK42GAE57AT5)) —
  the private Blend instance's admin (`beacon-blend-admin`): deployed
  and configured the Comet pool, Backstop, Pool Factory, Emitter, the
  private oracle, and the demo pool itself, and administers the
  oracle's price feed (it has no self-updating source, unlike
  Reflector/RedStone, so this account pushes it manually).

## Specifically identified, with context

| What | Tx hash | Notes |
| --- | --- | --- |
| Relayer verified end-to-end against the price guard | `9f9830f25b14356798d085d96b1af78b767be3c0a31ca5871ef6105e3b3d2af6` | First real relayer-submitted call, before any UI existed. |
| Agent-delegated capped borrow succeeds (0.1 ETH / ~1 USDC) | `871727fe12eb06812a9fbcdbb275280498e4a4c2a2e1097cb82943af067fa753` | Headless, no passkey. |
| Delegation grant: routing rule on `guarded_borrow` | `bc1ff30348cb2ba153e0426051d36e99658f7504511f4df137f989a82b6bc76d` | Rule #6. |
| Delegation grant: routing rule on the pool | `620f1ad6520c1bfa7d39e1b1233dd5231ade53b624094260eb6f6eac5bcc982f` | Rule #7. |
| Delegation grant: capped `SpendingLimitPolicy` rule | `1b2a4aa3ac493ffc24662a86e42b90c7a8da463fbaac6325a9995c6f573b02fd` | Rule #8 — the one that actually enforces the 0.2 ETH cap. |
| Holder's own direct borrow, real browser + passkey (0.5 ETH / 100 USDC) | `d7b8b528b0c289ec9397ce33a15653794c0f3b4ffa29e1b1932b8f81e7c5bdc3` | Through `BorrowPanel`, after fixing its `Error(WasmVm, InvalidAction)` argument-encoding bug. |
| Private oracle price refresh (ETH/BTC/USDC) | `091ee40d9c881e0ce47547cc4da2b4f611e150c05420d06168a72e30b2c8fe98` | The private pool's own oracle, separate from the price guard's Reflector/RedStone check — went ~27h stale across a day boundary and was refreshed; Blend's pool rejects borrows on a stale internal price (`PoolError::InvalidPrice = 1210`), independent of whether the price guard itself passes. |
| Agent-autopilot tick 1 (headless, unattended, 0.03 ETH / 1 USDC) | `255dc96c4466397249ee9b2c44f608f7a8df303435a025610fd3c16b0e7b0b1a` | From `scripts/agent-autopilot.mjs`. |
| Agent-autopilot tick 2 (headless, unattended, 0.03 ETH / 1 USDC) | `d53377fd29cd4569518ee67408c0754d0b8f65b50579853f5f836f0bd6576371` | Tick 3 was then correctly refused — `Error(Auth, InvalidAction)` — once the cap was exhausted; no hash exists for a refusal, by design (see `README.md`). |

## Full chronological list, `GADVAZMUQSVS4YB3H6VG3WP5VXXCFGZLVBSPSI5NVYZSGEHNEBP2KTBC`

The rest (mock-token issuance/mints, the price guard and guarded-borrow
contracts' deploys and redeploys, routine on-chain reads/writes during
development) — every one real, none fabricated:

```
415d5545fb0d6f2309082c5c02a6b6f2dd9935d289fcbe33ca408e6fca609708  2026-12-14T12:09:13Z
959769040595190c4d1225db80a7446e6f53aa0737381ef306a0aaf265253fe7  2026-12-14T12:12:58Z
9f9830f25b14356798d085d96b1af78b767be3c0a31ca5871ef6105e3b3d2af6  2026-12-14T12:40:33Z
d6ed611fecf62ef8b4e4e715536ad362fda58568c180d86452c78280f4f85b3d  2026-12-14T12:49:28Z
93a73b0e1c9d960dbc3cc80b59d8c494da05a549df1c5fe7eeabc54e5ef662a3  2026-12-14T12:55:38Z
2cc62a929ac7ddb1689c5f1bf0f87bf8a5f40f0c2fb241f4fa5fbf2cfae0a725  2026-12-14T12:56:03Z
3c9e6f6464a549f702a5faf31836234fe9fcff700510c2af6f3d2f5edc77f1ca  2026-12-14T12:56:23Z
3d5526f8fb31708e5610f7f1b4e2ed8e04ccc0350350f96e9e1d78aca3f08836  2026-12-14T12:56:38Z
b8c4f320174bbf28aa1c1df4991cc0d0756072dc55199df36493083d4c2e096e  2026-12-14T12:57:48Z
72b2173bbfff82c06974d2f34f35926e3d0b783f30aa7713d7c57c6700322733  2026-12-14T13:05:13Z
df859f8ea8be4e88d7a500f51262e1746cdfe7050693bf4c7ca9a957aceb5920  2026-12-14T13:07:33Z
21f4471e22e9f6ae659c06e3199754ac2d1e89d9d9476bcfc527c2c6e69c0388  2026-12-14T13:07:43Z
d56429610be3bc7beb266d59a0e5d713d83a8d7a521e69011c5ce48aa5b45edf  2026-12-14T13:07:58Z
b599ce7ff223b3ad83ab5a170e9a5c51b3f4f0ead76bc83bb6f7d4dff289c8ce  2026-12-14T13:08:08Z
7a804803c380728b4d582d865a97a478e36f627a0894978faa82bf2ebd15339b  2026-12-14T13:08:38Z
1b8c87f92df378b84ac334e4539da48c5b7f27e5c6f3d88ea4b7cf85bfaebe3a  2026-12-14T13:13:58Z
90d34d183314f6c18af9482a626615561e7595ba93c22ebb8ded3084c61b3fd8  2026-12-14T13:15:23Z
d96e1198402a9961b658f09ef0a417b80d3de98a532513efd67dc2fa5f7120ee  2026-12-14T13:26:43Z
2f8d1d4385c23cd723deffd964c4f55aaf96e483d113e35ce4a67cdd8bf71112  2026-12-14T15:30:13Z
36b188a232383d5a86b330004152c5cdc6b28255df1fc8ce662470f469203fff  2026-12-14T17:42:08Z
c6c15c33de30c0c0e27ce7aa84b5f5479be917ad9b203d7b734fae0990937aa8  2026-12-14T17:42:33Z
a7a3a0755d3d9b79fc6f59b9c1640495236bcfd7f50efe2ef125f784d2b299be  2026-12-14T17:43:23Z
650093833fd0a3334ea082722099580344138ae77a8bad470baa0a98fa4f4b6f  2026-12-14T17:43:53Z
ba9c572b3484f131f8b3da6741429f1cdcf71cdddee6259672851807d82bf13d  2026-12-14T17:50:18Z
bc1ff30348cb2ba153e0426051d36e99658f7504511f4df137f989a82b6bc76d  2026-12-14T17:51:08Z
620f1ad6520c1bfa7d39e1b1233dd5231ade53b624094260eb6f6eac5bcc982f  2026-12-14T17:51:38Z
1b2a4aa3ac493ffc24662a86e42b90c7a8da463fbaac6325a9995c6f573b02fd  2026-12-14T17:52:03Z
871727fe12eb06812a9fbcdbb275280498e4a4c2a2e1097cb82943af067fa753  2026-12-14T17:54:13Z
d7b8b528b0c289ec9397ce33a15653794c0f3b4ffa29e1b1932b8f81e7c5bdc3  2026-12-14T18:12:58Z
df5dbf94728eea32098c6245b614236f78b7f71bf1729c0469183912b3eb5440  2026-12-15T16:21:53Z
255dc96c4466397249ee9b2c44f608f7a8df303435a025610fd3c16b0e7b0b1a  2026-12-15T16:22:28Z
d53377fd29cd4569518ee67408c0754d0b8f65b50579853f5f836f0bd6576371  2026-12-15T16:22:43Z
```

## Full chronological list, `GAXGGOGYOKXY4I4GLDJYUCN4T4SCFODJZEYL4JEMWVC6XK42GAE57AT5`

The private Blend instance's deployment and configuration sequence
(Comet pool, Backstop, Pool Factory, Emitter, oracle, the demo pool
and its reserves — see `docs/ROADMAP.md` Phase 3 for the full deploy
order and why each piece was needed), plus the oracle price refresh
called out above:

```
5ea0e3cdd82f3121f820cdc4e44579b7599e165e737ca995aa0afa74cf70a0b1  2026-12-14T12:53:38Z
fd8f45c5467775ee768c8b245afa5ecbcbaa1d9d14458f757d2369fd3b5d0f42  2026-12-14T12:54:03Z
44ed109b8a6d849e39f30b4d2fc6eb340aba90dd98a3de7a0659470b669650a5  2026-12-14T12:54:28Z
3c9e6f6464a549f702a5faf31836234fe9fcff700510c2af6f3d2f5edc77f1ca  2026-12-14T12:56:23Z
3d5526f8fb31708e5610f7f1b4e2ed8e04ccc0350350f96e9e1d78aca3f08836  2026-12-14T12:56:38Z
6347e235132d112096e693804ad8bccb852fa1b5fbf0f60be79f70c16f592b89  2026-12-14T12:56:58Z
86e30b536ae27ad08e9176c3c7b8f6f138804274d034d013d7a30f775273bf57  2026-12-14T12:58:48Z
47ba06cadd7d88eb49023f7ecfa51f0d5fb5061277ee8794ad6ab69406efed8a  2026-12-14T12:59:38Z
cf7d9aca86e0b29ac016a12e407da6e37d8b1b6bcebc011531511f54d8a617b6  2026-12-14T13:00:03Z
540a6c62f96c52ef19a419ea19d5d951cdf655877003d0e509a952a1809e50f6  2026-12-14T13:01:43Z
ebf8249beea20ca8be55eba9d1c29bfefc5ac29569ffe2e6dc32fc462649e77c  2026-12-14T13:02:43Z
74d4da2fc6dca692cd8864187b10d8a0d32625e10f2a7e59bc4e4fee0a947d47  2026-12-14T13:03:18Z
a81709d9986350fef945ea9c123837d0b4a516ac638a1804fdd6b20a910387af  2026-12-14T13:03:33Z
b5384fb6c6e5e70a9aa405a4e52dfda05166b79bd7aec05a6c1ea1983357916f  2026-12-14T13:03:58Z
e14f27a2b3b4cd0690129395536aaead615b52346f78f85b1911a09aae0f4ab6  2026-12-14T13:04:08Z
64bbe42862c7e2c85331d9f892b01d8dee83ac595332a117495df9aba585f3ca  2026-12-14T13:04:23Z
555a6dd260e18e31e53854ea05af5f364686196b756c5b8262429458d1bef6fa  2026-12-14T13:04:38Z
75fe6415ca5c0a532e3ea273913abd9436144b9eca19795726596c76563ee061  2026-12-14T13:05:28Z
3f9faa0e94d5cc63fa5b654d6afbd504b0881a5964e76e296178c8cd8b244e13  2026-12-14T13:07:08Z
69bb8fa5e6ba8b97071b5148267184119f2831d8e1893e9ac11b735b13b79442  2026-12-14T13:07:18Z
d56429610be3bc7beb266d59a0e5d713d83a8d7a521e69011c5ce48aa5b45edf  2026-12-14T13:07:58Z
b599ce7ff223b3ad83ab5a170e9a5c51b3f4f0ead76bc83bb6f7d4dff289c8ce  2026-12-14T13:08:08Z
c9f692ef83ac0304ba11cd6ca9d87f1125f64dd64685e26982333b95a7bcd100  2026-12-14T13:09:08Z
f04de76fa54cfee4186ad79010c154f099b7433dd23afec92042387a197803bf  2026-12-14T13:09:58Z
1b1e5489396a9a705cf1631792d7fd47f8bc3cc06e889e90bb69424e84088898  2026-12-14T13:10:23Z
ce70bb20bb8f703f5bb09fc85797d01f7ce43727886551521241ffc2a502871e  2026-12-14T13:10:38Z
478d68e657a76a9b96d67a856685a1f53da65ea5a66d7840fd60d0acc43a6dda  2026-12-14T13:10:53Z
4973cd090f716968d1c45a214e21455fbdb4a15248e1de662c002560021b41bd  2026-12-14T13:11:18Z
e570bb37bcaeb0cd0ffe5efa052b66721d1833a21579f359b2b4e84937f7a03a  2026-12-14T13:11:33Z
bf10f31a4e904502c21ee5678599505e564a4f3bb1d96402023e5bf03eca83d6  2026-12-14T13:11:43Z
52de067fdf6d35f165817c4d5db48d2dcd029ebaba86efb768e3c3c7a059afd8  2026-12-14T13:12:13Z
1bc28329309bd7cb83d6dc79128c1b6ecc1ba9e52784e4d85f1fb6d4de5dbbfc  2026-12-14T13:12:23Z
48e8d83d1bfaac3e8a2f90802cb6b2bbd20fa39d49f907fe4a1e617bc5fe8da2  2026-12-14T13:12:43Z
6decec6e1c80705a51d87842e55aa9fd5289f3a6b66e8deda55a927104618d50  2026-12-14T13:13:03Z
885f05e56d011df5f64505cbf21183f9dab7475699d9ead9bbeab091f85fbbe1  2026-12-14T13:14:18Z
a874f8fccc76db03a39e9246a36b77f910cdbe23ac71c8f86bebf0505e2190b5  2026-12-14T13:20:53Z
ecf1a4fe2d23eca7205a254909d264c141714713266e4cfe5e6472590b12687b  2026-12-14T13:21:03Z
23e9b726f91661de3839e37b49df6c237f37b0b3fd815867629d03061c3c1ab9  2026-12-14T13:21:33Z
780601ddff6557c0b5a500e4536a014d1e2d70f752146cf9de1090cb235f4d40  2026-12-14T13:24:03Z
2ae3131ee89aaf038c44365b01ae7d9b24dfc1b22d1518b87fa5a8bf52e3d688  2026-12-14T13:24:13Z
be94d7f7eb937603400f3d0af2558185e45ce163cf3c2f4ea6b7530d336b69bc  2026-12-14T13:24:53Z
4e7a4e0c22d6c03bc34b265d3cce7fbd0009bb0f6c3a8dd9791717f553543b13  2026-12-14T13:25:33Z
4af9bf7bae6d33f59a068de7de1f21b9e66c52455165cd6ba28c49c6048c9992  2026-12-14T13:26:18Z
091ee40d9c881e0ce47547cc4da2b4f611e150c05420d06168a72e30b2c8fe98  2026-12-15T16:20:03Z
```

## What's deliberately not here

Reads (price-guard `check()` calls, Blend `get_positions`/reserve
reads, oracle `lastprice` reads, the two genuine guard refusals
discussed in `README.md`) never reach Horizon at all — Soroban
read-only simulations and rejected-at-simulation calls are never
broadcast, so there is no tx hash to list for them. That absence is
itself the evidence: a refusal that never got submitted is a stronger
proof of the guard working than a hash would be.
