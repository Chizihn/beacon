import { SmartAccountKit, IndexedDBStorage } from "smart-account-kit";

// Testnet addresses confirmed live 2026-12-14 (re-verified on-chain via
// `stellar contract invoke ... -- --help`, not just taken from docs) —
// see docs/ARCHITECTURE.md for sourcing. These are stellar/smart-account-kit's
// shared testnet deployment (v0.8.0 wallets, dated 2026-10-25).
const ACCOUNT_WASM_HASH =
  "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const WEBAUTHN_VERIFIER_ADDRESS =
  "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F";
const ED25519_VERIFIER_ADDRESS =
  "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4";

let kit: SmartAccountKit | null = null;

/**
 * SmartAccountKit touches window/IndexedDB, so it can only be constructed
 * in the browser. Callers must only call this from client components.
 */
export function getSmartAccountKit(): SmartAccountKit {
  if (typeof window === "undefined") {
    throw new Error("getSmartAccountKit() must only be called in the browser");
  }
  if (kit) return kit;

  kit = new SmartAccountKit({
    rpcUrl:
      process.env.NEXT_PUBLIC_STELLAR_RPC_URL ??
      "https://soroban-testnet.stellar.org",
    networkPassphrase:
      process.env.NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE ??
      "Test SDF Network ; September 2015",
    accountWasmHash: ACCOUNT_WASM_HASH,
    webauthnVerifierAddress: WEBAUTHN_VERIFIER_ADDRESS,
    ed25519VerifierAddress: ED25519_VERIFIER_ADDRESS,
    // Relayer proxy isn't built yet (see docs/SCOPE.md item 1). Until then,
    // deployerSecret is a temporary funded TESTNET-ONLY keypair that pays
    // deployment fees directly, so wallet creation can be tested locally.
    // This is explicitly a dev stopgap, not the real sponsored-fee flow —
    // it's a secret key shipped to the browser, which is fine for a
    // throwaway testnet account and never acceptable on mainnet.
    relayerUrl: process.env.NEXT_PUBLIC_RELAYER_URL,
    deployerSecret: process.env.NEXT_PUBLIC_DEV_DEPLOYER_SECRET,
    storage: new IndexedDBStorage(),
  });

  return kit;
}
