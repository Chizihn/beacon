import { rpc } from "@stellar/stellar-sdk";
import { MAINNET, TESTNET } from "@/lib/config";

/**
 * Shared network access — one place that knows how to get an `rpc.Server`
 * and the matching network config, reused by every contract client and
 * by the relayer. No file should construct `new rpc.Server(...)` on its
 * own; import this instead.
 */
export type NetworkName = "testnet" | "mainnet";

export function getNetworkConfig(network: NetworkName) {
  return network === "testnet" ? TESTNET : MAINNET;
}

const servers = new Map<NetworkName, rpc.Server>();

export function getRpcServer(network: NetworkName): rpc.Server {
  const existing = servers.get(network);
  if (existing) return existing;
  const server = new rpc.Server(getNetworkConfig(network).rpcUrl);
  servers.set(network, server);
  return server;
}
