import { SmartAccountKit, IndexedDBStorage } from "smart-account-kit";
import { TESTNET } from "@/lib/config";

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
    rpcUrl: TESTNET.rpcUrl,
    networkPassphrase: TESTNET.networkPassphrase,
    accountWasmHash: TESTNET.smartAccount.accountWasmHash,
    webauthnVerifierAddress: TESTNET.smartAccount.webauthnVerifierAddress,
    ed25519VerifierAddress: TESTNET.smartAccount.ed25519VerifierAddress,
    // The real relayer (see lib/relayer.ts / app/api/relayer) replaces
    // the old dev-only funded-deployer stopgap. `deployerSecret` is
    // intentionally not set anymore — no secret key ships to the browser.
    relayerUrl: process.env.NEXT_PUBLIC_RELAYER_URL,
    storage: new IndexedDBStorage(),
  });

  return kit;
}
