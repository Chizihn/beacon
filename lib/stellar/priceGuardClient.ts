import { Client, type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { TESTNET } from "@/lib/config";
import { getNetworkConfig, type NetworkName } from "@/lib/stellar/rpc";

/**
 * Typed client for the price-guard contract (contracts/contracts/price-guard),
 * built from its real on-chain spec via `Client.from` — no hand-rolled
 * XDR, no generated-package to keep in sync by hand. The only thing
 * confirmed by trial against the live contract rather than inferred:
 * a Rust fieldless-variant enum (`SupportedAsset::Eth`) is passed as
 * `{ tag: "Eth", values: undefined }`, not a plain string — matching
 * standard Soroban JS codegen conventions, but worth stating since it's
 * not obvious from the Rust side alone.
 */

export type SupportedAsset = { tag: "Eth"; values: undefined } | { tag: "Btc"; values: undefined };

export const Asset = {
  Eth: { tag: "Eth", values: undefined } satisfies SupportedAsset,
  Btc: { tag: "Btc", values: undefined } satisfies SupportedAsset,
} as const;

export interface OracleReading {
  source: string;
  price: bigint;
  decimals: number;
  timestamp: bigint;
}

export interface GuardResult {
  passed: boolean;
  readings: OracleReading[];
  spread_bps: number;
  reason: string;
}

interface PriceGuardMethods {
  check(args: { asset: SupportedAsset }): Promise<AssembledTransaction<GuardResult>>;
}

export async function getPriceGuardClient(network: NetworkName = "testnet") {
  const cfg = getNetworkConfig(network);
  const contractId =
    network === "testnet"
      ? TESTNET.contracts.priceGuard
      : (() => {
          throw new Error("No price-guard deployment on mainnet — only testnet for now.");
        })();

  return Client.from<PriceGuardMethods>({
    contractId,
    networkPassphrase: cfg.networkPassphrase,
    rpcUrl: cfg.rpcUrl,
  });
}

/** Read-only convenience wrapper: simulate `check(asset)` and return the
 * decoded result directly — this is a pure read, no signing needed. */
export async function checkGuard(asset: SupportedAsset, network: NetworkName = "testnet"): Promise<GuardResult> {
  const client = await getPriceGuardClient(network);
  const tx = await client.check({ asset });
  const sim = await tx.simulate();
  return sim.result;
}
