/**
 * Single source of truth for every network-specific contract address
 * and endpoint this project uses. Both TESTNET and MAINNET are needed
 * simultaneously at runtime — the interactive guarded-borrow flow runs
 * on testnet (see docs/SCOPE.md item 2 for why), while the public
 * transparency page reads real deJAAA/deJTRSY prices from mainnet.
 * This is not an env-var network switch; each caller picks whichever
 * object its purpose actually needs.
 *
 * Every address here was independently confirmed on-chain this session
 * (via `stellar contract invoke`), not just copied from docs — see
 * docs/RESEARCH.md for the full sourcing and dates.
 */

export const TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: "Test SDF Network ; September 2015",

  // smart-account-kit (stellar/smart-account-kit v0.11.1), confirmed
  // live 2026-12-14 — re-verify if it's been a while.
  smartAccount: {
    accountWasmHash:
      "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
    webauthnVerifierAddress:
      "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
    ed25519VerifierAddress:
      "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4",
    // OpenZeppelin's real, audited spending-limit policy (v0.8.0
    // testnet deployment) — reused as-is for Phase 5's agent
    // delegation, rather than writing a new untested policy contract.
    // Confirmed via its real on-chain interface (`install`, `enforce`,
    // `get_spending_limit_data`) — see docs/RESEARCH.md.
    spendingLimitPolicy: "CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5",
  },

  // Oracle testnet contracts the price-guard contract reads directly.
  oracles: {
    reflectorCexDex: "CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63",
    redstoneMultiFeed: "CBIHT4HVRIT5OMVLSXZ44J2ZAXYBDDGOSCN3LTN2DOC6SWHDS5IP6BK3",
  },

  // Blend's shared testnet deployment — exists, but unused: no pool
  // on it is borrowable, and wETH/wBTC can't be minted by us (their
  // admin is Blend's own key, same dead end BLND had) — see
  // docs/RESEARCH.md's Phase 3 writeup. Kept here only for reference/
  // oraclemock's address, not for reserves or collateral.
  blendShared: {
    poolFactory: "CDV6RX4CGPCOKGTBFS52V3LMWQGZN3LCQTXF5RVPOOCG4XVMHXQ4NTF6",
    xlm: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
    blnd: "CB22KRA3YZVCNCQI64JQ5WE7UY2VAV7WFLK6A2JN3HEX56T2EDAFO7QF",
    usdc: "CAQCFVLOBK5GIULPNZRGATJJMIZL5BSP7X5YJVMGCPTUEPFM4AVSRCJU",
    weth: "CAZAQB3D7KSLSNOSQKYD2V4JP5V2Y3B4RDJZRLBFCCIXDCTE3WHSY3UE",
    wbtc: "CAP5AMC2OHNVREO66DFIN6DHJMPOBAJ2KCDDIMFBR7WWJH5RZBFM3UEI",
    oraclemock: "CAZOKR2Y5E2OSWSIBRVZMJ47RUTQPIGVWSAQ2UISGAVC46XKPGDG5PKI",
  },

  // Our own deployed contracts.
  contracts: {
    // Second deployment — the first (CDT6FYYQJK5KS2TPT2DDJFEXBYWYWATBJUKYK46JMSGVYVWY6FCWDBYS,
    // still live, lacks `update_thresholds`) was initialized with a
    // 1800s staleness threshold tuned for a liquid-crypto assumption;
    // RedStone's testnet feed turned out to go stale for an hour at a
    // time in practice (see docs/RESEARCH.md's Phase 4 writeup), so
    // this redeploy uses a testnet-realistic 21600s (6h) threshold and
    // adds an admin `update_thresholds` so this doesn't need a
    // redeploy again next time.
    priceGuard: "CBJ6R6M6EETTGL7KF36CTCB2LH3R2GK65YAWVVUPRFR2NVMDF3GBQTUL",
    // Second deployment too, pointed at the price-guard above. The
    // first (CBTN4LJH7AEUQB72ZQOZNSLQ2I67C44MDTCDUCL4ULMCEEDDA36N7ECO)
    // pointed at the first price-guard instance and is abandoned.
    guardedBorrow: "CCFYS47WM5S746WEQL6HT7G5MMXKLNC6E753Q5JQB73FKV7OZYMSVFRR",

    // Our own mock tokens — we hold the issuer key, mint freely.
    // "eth"/"btc" deliberately share the real symbol so Reflector and
    // RedStone price them exactly like the genuine assets (both key
    // crypto prices by symbol, not by contract address) — see
    // docs/RESEARCH.md's Phase 3 writeup for why this was necessary.
    mockTokens: {
      blnd: "CAO6MOUPO7EAVMO5NKJZNX7EUJCPSAF3JPNO36HLPLGEJJH462D6T3CV",
      usdc: "CDGRPC3GEAUDI4HXKFFDZEVDBJNY6MPAYZKC5FIJJCQ545AAL5F2KDAV",
      eth: "CBTFCKTJG7IU7YFXD7OY6WJNH7MQZC6EOPXZZCRCTWORSHEFW65HNC3D",
      btc: "CBGIELR6D23HEGZQVFZBTOS6DPI4GILTKK75523AKJT32X4CJZHFTIHE",
    },

    // The private Blend instance (own Comet pool, Backstop, Pool
    // Factory, oracle) — see docs/ROADMAP.md Phase 3 for the full
    // deploy sequence and why each piece is needed.
    privateBlend: {
      comet: "CA7JESH5C3RQNIHNDAHKAKM63F56ZBHEOJV26CUMGLO6PFZUH3SBWBKR",
      backstop: "CBG55XJ6W5ZJJZAFN542CCBN4KSDWSE55QOTF6DGXEBVBK2KOXJ23CBE",
      poolFactory: "CCZX7QSAMVSJE6LCKI72S6COI7H6XU5P6BZ6FCNQIJK4JPXRIPXGJ4WE",
      emitter: "CB34VOFCYY5WXMRSIGRTAT7DPXK5BG3VPXJF7QATEV442JIYQTKHIPUG",
      // Our own oracle instance (same wasm as Blend's oraclemock, our
      // own deployment) — Blend's pool oracle is immutable once set,
      // so this had to be ours from the start, not Blend's shared one.
      oracle: "CDK77CBSZ4DHNW52XUVDRH5RC5S4AVH2WP7O3ZCTO5QAQVOBL37HTLEX",
      // The actual demo pool. "BeaconDemo" and "BeaconDemo2" (below)
      // are dead-end earlier attempts, kept deployed but unused —
      // harmless to leave, not worth the cleanup. Real pool is "pool".
      pool: "CDA7QIX3KL3QRGUPOCBKXBDVL7JLGYVYKM4XLOQEG6FXAE5CXWWSLVN7",
      deadEnds: {
        // Used Blend's shared wETH/wBTC as reserves — we can't mint
        // either, so this pool can never have real collateral in it.
        beaconDemo: "CDMHC77ZCX3BUQ7DTAT5LEK7WLA3QZSWT5EUNQVCOBCY5HQNQDCEVIFT",
        // Used Blend's shared oraclemock, which has no price for our
        // own mock ETH/BTC — and a pool's oracle can't be changed
        // after creation.
        beaconDemo2: "CATWF7IICT7IXHOGT2NTFUEYTUILPCIEEFVQY3K5E3DS6ESXJMWXJEWI",
      },
    },
  },
} as const;

export const MAINNET = {
  rpcUrl: "https://mainnet.sorobanrpc.com",
  networkPassphrase: "Public Global Stellar Network ; September 2015",

  // RedStone's real, live, NAV-based feeds for Centrifuge's actual
  // tokenized treasury wrapper tokens — the transparency page reads
  // these directly, not through the price-guard contract (that
  // contract's guard logic is demoed against the testnet stand-in
  // instead; only one real oracle source is confirmed for these two
  // tokens, so there's no real cross-oracle spread to compute here
  // yet — see docs/RESEARCH.md).
  redstoneRwaFeeds: {
    deJAAA: "CB3J6JU2L26HUMWPINRCUACGPJPSQPKPHSZLGQ2VV7YCJBFWERECZB7O",
    deJTRSY: "CBOERMDX6PS5QYPBCCTV26JUJIVPQ2MCODQGQFOWVVGFJZLARZCBWTDK",
  },
} as const;
