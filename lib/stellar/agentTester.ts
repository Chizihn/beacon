import { Keypair, xdr } from "@stellar/stellar-sdk";
import { type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { TESTNET } from "@/lib/config";
import { getContractClient, getRpcServer } from "@/lib/stellar/rpc";
import { getGuardedBorrowClient } from "@/lib/stellar/guardedBorrowClient";
import { Asset } from "@/lib/stellar/priceGuardClient";

/**
 * Browser-side counterpart to `scripts/lib/agent-borrow-core.mjs`:
 * runs the exact same headless Ed25519 signing flow (`Ed25519Signer`
 * + `signAuthEntryWithSigners` -> `/api/relayer`) so a visitor on the
 * live site can test their delegated agent and watch
 * `SpendingLimitPolicy` block over-cap attempts without needing to
 * clone the repo and run Node scripts locally.
 */

const REQUEST_TYPE_WITHDRAW_COLLATERAL = 3;
const REQUEST_TYPE_REPAY = 5;

export interface AgentRuleIds {
  borrow: number;
  pool: number;
  token: number;
  usdc: number;
}

export type AgentActionResult =
  | { success: true; hash: string }
  | { success: false; error: string };

interface PoolRequest {
  address: string;
  amount: bigint;
  request_type: number;
}

interface PoolSubmitMethods {
  submit(args: {
    from: string;
    spender: string;
    to: string;
    requests: PoolRequest[];
  }): Promise<AssembledTransaction<unknown>>;
}

function toRawAmount(decimalAmount: string): bigint {
  const value = Number(decimalAmount);
  if (!Number.isFinite(value) || value <= 0) return BigInt(0);
  return BigInt(Math.round(value * 1e7));
}

async function signAndSubmitWithAgent(
  builtTx: AssembledTransaction<unknown>["built"],
  agentKeypair: Keypair,
  contextRuleIds: number[]
): Promise<AgentActionResult> {
  if (!builtTx) {
    return { success: false, error: "Transaction was not built during simulation." };
  }
  const op = builtTx.operations[0];
  if (!op || op.type !== "invokeHostFunction") {
    return { success: false, error: `Unexpected operation type: ${op?.type ?? "none"}` };
  }

  const authEntries = op.auth ?? [];
  const smartAccountEntry = authEntries.find((e) => e.toXdrObject().credentials.type === 2);
  if (!smartAccountEntry) {
    return { success: false, error: "No Address-credentials auth entry found for smart account." };
  }

  const { Ed25519Signer, signAuthEntryWithSigners, KNOWN_AUTH_DIGEST_SCHEMES } = await import(
    "smart-account-kit"
  );
  const authDigestScheme = KNOWN_AUTH_DIGEST_SCHEMES[TESTNET.smartAccount.accountWasmHash];
  if (!authDigestScheme) {
    return { success: false, error: "Unknown smart account auth digest scheme." };
  }

  const server = getRpcServer("testnet");
  const latestLedger = await server.getLatestLedger();
  const agentSigner = new Ed25519Signer(agentKeypair, TESTNET.smartAccount.ed25519VerifierAddress);

  const signedEntry = await signAuthEntryWithSigners(smartAccountEntry, [agentSigner], {
    networkPassphrase: TESTNET.networkPassphrase,
    authDigestScheme,
    contextRuleIds,
    expiration: latestLedger.sequence + 100,
  });

  const funcXdr = op.func.toXDR("base64");
  const authXdrs = authEntries.map((e) =>
    (e === smartAccountEntry ? xdr.SorobanAuthorizationEntry.fromXDR(signedEntry.toXDR()) : e).toXDR(
      "base64"
    )
  );

  const relayerUrl = process.env.NEXT_PUBLIC_RELAYER_URL ?? "/api/relayer";
  const res = await fetch(relayerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ func: funcXdr, auth: authXdrs }),
  });
  const body = (await res.json()) as { success?: boolean; hash?: string; error?: string };

  if (body.success && body.hash) {
    return { success: true, hash: body.hash };
  }
  return { success: false, error: body.error ?? "Relayer reported failure" };
}

export async function runAgentBorrow(params: {
  smartAccountAddress: string;
  agentKeypair: Keypair;
  ruleIds: AgentRuleIds;
  collateralEth: string;
  borrowUsdc: string;
}): Promise<AgentActionResult> {
  const collateralRaw = toRawAmount(params.collateralEth);
  const borrowRaw = toRawAmount(params.borrowUsdc);
  if (collateralRaw === BigInt(0) || borrowRaw === BigInt(0)) {
    return { success: false, error: "Enter positive collateral and borrow amounts." };
  }

  try {
    const client = await getGuardedBorrowClient(TESTNET.contracts.guardedBorrow, "testnet");
    const tx = await client.guarded_borrow({
      user: params.smartAccountAddress,
      collateral: Asset.Eth,
      collateral_amount: collateralRaw,
      borrow_amount: borrowRaw,
    });
    return await signAndSubmitWithAgent(tx.built, params.agentKeypair, [
      params.ruleIds.borrow,
      params.ruleIds.pool,
      params.ruleIds.token,
    ]);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function runAgentRepay(params: {
  smartAccountAddress: string;
  agentKeypair: Keypair;
  ruleIds: AgentRuleIds;
  repayUsdc?: string;
  withdrawEth?: string;
}): Promise<AgentActionResult> {
  const repayRaw = toRawAmount(params.repayUsdc ?? "0");
  const withdrawRaw = toRawAmount(params.withdrawEth ?? "0");
  const requests: PoolRequest[] = [];
  if (repayRaw > BigInt(0)) {
    requests.push({
      address: TESTNET.contracts.mockTokens.usdc,
      amount: repayRaw,
      request_type: REQUEST_TYPE_REPAY,
    });
  }
  if (withdrawRaw > BigInt(0)) {
    requests.push({
      address: TESTNET.contracts.mockTokens.eth,
      amount: withdrawRaw,
      request_type: REQUEST_TYPE_WITHDRAW_COLLATERAL,
    });
  }
  if (requests.length === 0) {
    return { success: false, error: "Enter a positive repay or withdraw amount." };
  }

  try {
    const client = await getContractClient<PoolSubmitMethods>(
      TESTNET.contracts.privateBlend.pool,
      "testnet"
    );
    const tx = await client.submit({
      from: params.smartAccountAddress,
      spender: params.smartAccountAddress,
      to: params.smartAccountAddress,
      requests,
    });
    const contextRuleIds =
      repayRaw > BigInt(0)
        ? [params.ruleIds.pool, params.ruleIds.usdc]
        : [params.ruleIds.pool];
    return await signAndSubmitWithAgent(tx.built, params.agentKeypair, contextRuleIds);
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}
