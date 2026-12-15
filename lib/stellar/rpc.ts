import { rpc } from "@stellar/stellar-sdk";
import { Client } from "@stellar/stellar-sdk/contract";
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

/**
 * `Client.from` fetches a contract's spec from chain on every call —
 * a real, measured cost (the positions endpoint's reads were taking
 * ~5s), and wasted, since a deployed contract's spec never changes.
 * Cached per contract address, process-lifetime, same pattern as
 * `getRpcServer` above. No file should call `Client.from` directly;
 * import this instead.
 */
const contractClients = new Map<string, Promise<unknown>>();

export function getContractClient<T>(
  contractId: string,
  network: NetworkName
): Promise<Client & T> {
  const key = `${network}:${contractId}`;
  const existing = contractClients.get(key);
  if (existing) return existing as Promise<Client & T>;

  const cfg = getNetworkConfig(network);
  const promise = Client.from<T>({
    contractId,
    networkPassphrase: cfg.networkPassphrase,
    rpcUrl: cfg.rpcUrl,
  });
  contractClients.set(key, promise);
  return promise;
}
