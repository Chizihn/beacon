import "server-only";
import { Account, Address, Keypair, Operation, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { rpc } from "@stellar/stellar-sdk";
import { TESTNET } from "@/lib/config";
import { getNetworkConfig, getRpcServer } from "@/lib/stellar/rpc";

/**
 * A minimal, self-hosted fee-sponsoring relayer: a single server-side
 * funded testnet account signs and submits on the caller's behalf, so
 * the user never needs their own XLM. This is deliberately NOT the
 * `smart-account-kit` reference relayer-proxy pattern, which delegates
 * everything (simulation, signing, fee payment, and parallel
 * submission across channel accounts) to "OpenZeppelin Relayer
 * Channels" — a paid third-party service this project doesn't have
 * credentials for (see docs/ROADMAP.md Phase 1 and docs/RESEARCH.md
 * for the reference implementation this was checked against).
 *
 * Known, accepted limitation: a single source account serializes
 * sequence numbers, so concurrent requests can collide
 * (`tx_bad_seq`). Fine for a hackathon demo's traffic; a real
 * production relayer would need a sequence-number queue or multiple
 * channel accounts. Said here plainly, not glossed over.
 */

const BASE_FEE = "100000"; // stroops; generous ceiling, simulation sets the real fee

// The exact, fixed contracts this relayer legitimately pays fees for —
// everything Beacon's own frontend/scripts/agent tooling invokes
// directly (not through a user's smart-account `execute` wrapper).
// Anything else gets rejected before simulation, let alone signing.
const KNOWN_CONTRACTS = new Set<string>([
  TESTNET.contracts.priceGuard,
  TESTNET.contracts.guardedBorrow,
  TESTNET.contracts.privateBlend.pool,
  TESTNET.contracts.mockTokens.eth,
  TESTNET.contracts.mockTokens.btc,
  TESTNET.contracts.mockTokens.usdc,
  TESTNET.contracts.mockTokens.blnd,
  TESTNET.smartAccount.spendingLimitPolicy,
]);

/**
 * Rejects any host function that doesn't target one of Beacon's own
 * contracts, or a genuine `smart-account-kit` wallet (verified by its
 * deployed/deploying Wasm hash, not just its address shape) — without
 * this, `/api/relayer` would sign and pay real fees for *any*
 * syntactically valid Soroban call a client POSTs, regardless of what
 * contract it targets. A self-call through a user's own wallet (e.g.
 * `kit.execute()` for a borrow, or `kit.rules.add/remove` for agent
 * delegation) is legitimate even though the wallet's address varies
 * per user — that's what the Wasm-hash check covers; a flat address
 * allowlist alone would've broken those flows.
 */
async function assertAllowedHostFunction(
  hostFunction: xdr.HostFunction,
  server: rpc.Server
): Promise<void> {
  if (hostFunction.type === "hostFunctionTypeInvokeContract") {
    const contractAddress = Address.fromScAddress(
      hostFunction.invokeContract.contractAddress
    ).toString();
    if (KNOWN_CONTRACTS.has(contractAddress)) return;

    const instance = await server.getContractInstance(contractAddress).catch(() => null);
    if (
      instance?.executable.type === "contractExecutableWasm" &&
      instance.executable.wasmHash.toString() === TESTNET.smartAccount.accountWasmHash
    ) {
      return;
    }
    throw new Error(
      `Relayer only sponsors fees for Beacon's own contracts and wallets, not ${contractAddress}`
    );
  }

  if (
    hostFunction.type === "hostFunctionTypeCreateContract" ||
    hostFunction.type === "hostFunctionTypeCreateContractV2"
  ) {
    const args =
      hostFunction.type === "hostFunctionTypeCreateContract"
        ? hostFunction.createContract
        : hostFunction.createContractV2;
    if (
      args.executable.type === "contractExecutableWasm" &&
      args.executable.wasmHash.toString() === TESTNET.smartAccount.accountWasmHash
    ) {
      return;
    }
    throw new Error("Relayer only sponsors deploying Beacon's own smart-account wallet contract");
  }

  throw new Error(`Relayer does not sponsor host function type: ${hostFunction.type}`);
}

function getRelayerKeypair(): Keypair {
  const secret = process.env.RELAYER_SECRET;
  if (!secret) {
    throw new Error(
      "RELAYER_SECRET is not set — see .env.local.example. This must never be a NEXT_PUBLIC_ var."
    );
  }
  return Keypair.fromSecret(secret);
}

// Matches what smart-account-kit's RelayerClient actually parses
// (checked against its installed dist/relayer.js, not just the docs):
// `success` + `hash` + `status` at the root on success; `success:
// false` + `error` (+ optional `errorCode`) on failure.
export type RelayerResult =
  | { success: true; hash: string; status: "SUCCESS" }
  | { success: false; error: string; errorCode?: string };

/**
 * Matches smart-account-kit's relayer-proxy request shape for the
 * `{func, auth}` case (invoke flows and shared-deployer deployments —
 * see lib/smartAccountKit.ts's comment on why custom-deployer `{xdr}`
 * isn't needed here).
 */
export async function submitHostFunction(
  funcXdrBase64: string,
  authXdrBase64: string[]
): Promise<RelayerResult> {
  const server = getRpcServer("testnet");
  const networkPassphrase = getNetworkConfig("testnet").networkPassphrase;
  const relayerKeypair = getRelayerKeypair();

  let account: Account;
  try {
    account = await server.getAccount(relayerKeypair.publicKey());
  } catch (err) {
    return {
      success: false,
      error: `Relayer account not found/funded on testnet: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }

  const hostFunction = xdr.HostFunction.fromXDR(funcXdrBase64, "base64");
  const authEntries = authXdrBase64.map((a) =>
    xdr.SorobanAuthorizationEntry.fromXDR(a, "base64")
  );

  try {
    await assertAllowedHostFunction(hostFunction, server);
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      errorCode: "CONTRACT_NOT_ALLOWED",
    };
  }

  const builtTx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction, auth: authEntries }))
    .setTimeout(60)
    .build();

  const sim = await server.simulateTransaction(builtTx);
  if (rpc.Api.isSimulationError(sim)) {
    return { success: false, error: `Simulation failed: ${sim.error}` };
  }
  if (rpc.Api.isSimulationRestore(sim)) {
    return {
      success: false,
      error: "Simulation requires a state restore — not handled by this relayer yet.",
    };
  }

  const assembledTx = rpc.assembleTransaction(builtTx, sim).build();
  assembledTx.sign(relayerKeypair);

  const sendResult = await server.sendTransaction(assembledTx);
  if (sendResult.status === "ERROR") {
    return {
      success: false,
      error: `sendTransaction failed: ${JSON.stringify(sendResult.errorResult)}`,
    };
  }

  // Poll for a terminal status — the demo's traffic is low enough that
  // simple polling is fine; no need for a job queue here.
  let getResult = await server.getTransaction(sendResult.hash);
  const deadline = Date.now() + 30_000;
  while (getResult.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    if (Date.now() > deadline) {
      return { success: false, error: "Timed out waiting for transaction confirmation" };
    }
    await new Promise((r) => setTimeout(r, 1500));
    getResult = await server.getTransaction(sendResult.hash);
  }

  if (getResult.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    return {
      success: false,
      error: `Transaction failed with status: ${getResult.status}`,
      errorCode: "ONCHAIN_FAILED",
    };
  }

  return { success: true, hash: sendResult.hash, status: "SUCCESS" };
}
