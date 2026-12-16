/**
 * Core logic for agent-side headless Blend actions (Phase 5 — see
 * docs/ROADMAP.md and docs/ARCHITECTURE.md). Shared by the one-shot
 * CLI scripts, `scripts/agent-autopilot.mjs`, and the MCP server, so
 * none of them drift into separate copies of the same proven path.
 *
 * No browser, no WebAuthn: the agent signs with nothing but its own
 * Ed25519 secret key, via smart-account-kit's `signAuthEntryWithSigners`
 * — built for exactly this ("an agent that holds an Ed25519 key"),
 * confirmed from the kit's own source rather than assumed.
 */
import { Client } from "@stellar/stellar-sdk/contract";
import { Keypair, rpc } from "@stellar/stellar-sdk";
import {
  Ed25519Signer,
  signAuthEntryWithSigners,
  KNOWN_AUTH_DIGEST_SCHEMES,
} from "smart-account-kit";

export const RPC_URL = "https://soroban-testnet.stellar.org";
export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const ED25519_VERIFIER = "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4";
export const ACCOUNT_WASM_HASH = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
export const GUARDED_BORROW = "CCFYS47WM5S746WEQL6HT7G5MMXKLNC6E753Q5JQB73FKV7OZYMSVFRR";
export const PRIVATE_BLEND_POOL = "CDA7QIX3KL3QRGUPOCBKXBDVL7JLGYVYKM4XLOQEG6FXAE5CXWWSLVN7";
export const MOCK_USDC = "CDGRPC3GEAUDI4HXKFFDZEVDBJNY6MPAYZKC5FIJJCQ545AAL5F2KDAV";
export const MOCK_ETH = "CBTFCKTJG7IU7YFXD7OY6WJNH7MQZC6EOPXZZCRCTWORSHEFW65HNC3D";
export const MOCK_BTC = "CBGIELR6D23HEGZQVFZBTOS6DPI4GILTKK75523AKJT32X4CJZHFTIHE";
// Overridable via BEACON_APP_URL so this works against a deployed
// instance, not just a local `pnpm dev` — the MCP server's own
// read-only tools already honored this env var, while this, the
// write path, silently didn't (a real bug: setting BEACON_APP_URL
// for the MCP server made the read tools hit the deployed site while
// agent_borrow/agent_repay still tried localhost and failed there).
export const RELAYER_URL = `${process.env.BEACON_APP_URL ?? "http://localhost:3000"}/api/relayer`;

// Confirmed from Blend's real pool source (blend-capital/blend-contracts-v2,
// pool/src/pool/actions.rs's RequestType enum), not guessed.
const REQUEST_TYPE_WITHDRAW_COLLATERAL = 3;
const REQUEST_TYPE_REPAY = 5;

// `Client.from()`'s `publicKey` is only the transaction's classic
// G-address simulation/building source, never the smart account's own
// C-address (a contract, not a keypair — passing it here fails
// decoding it as an Ed25519 public key). The real on-chain fee payer
// is the relayer's own account on actual submission; this is just
// scaffolding to get a valid, buildable transaction to simulate
// against.
const SIMULATION_SOURCE = "GDIZSY6ABRFLY6WILU3PJDVGJLK66DSNCI6VR52HREN7KF5YHKDQDR4T";

const server = new rpc.Server(RPC_URL);

/**
 * Shared tail end of every agent-signed call: pull the smart account's
 * real unsigned auth entry out of a simulated transaction, sign it
 * headlessly with the agent's own key under the given context rules,
 * and submit through the relayer. `contextRuleIds` must match, in
 * order, the real auth contexts the smart account's `__check_auth`
 * will see for this specific call tree — verified per-caller (see
 * `attemptAgentBorrow` and `attemptAgentRepay`), never assumed.
 */
async function signAndSubmitAgentTx(tx, agentSigner, contextRuleIds) {
  const op = tx.built.operations[0];
  if (op.type !== "invokeHostFunction") {
    return { success: false, error: `Unexpected operation type: ${op.type}` };
  }
  const authEntries = op.auth ?? [];
  // `.toXdrObject()` returns a plain JS object, not an XDR class with
  // accessor methods (confirmed by inspection, not assumed) —
  // `credentials.type === 2` is the Address/AddressV2 variant.
  const smartAccountEntry = authEntries.find((e) => e.toXdrObject().credentials.type === 2);
  if (!smartAccountEntry) {
    return { success: false, error: "No Address-credentials auth entry found for the smart account" };
  }

  const latestLedger = await server.getLatestLedger();
  const signedEntry = await signAuthEntryWithSigners(smartAccountEntry, [agentSigner], {
    networkPassphrase: NETWORK_PASSPHRASE,
    authDigestScheme: KNOWN_AUTH_DIGEST_SCHEMES[ACCOUNT_WASM_HASH],
    contextRuleIds,
    expiration: latestLedger.sequence + 100,
  });

  const funcXdr = op.func.toXDR("base64");
  const authXdrs = authEntries.map((e) =>
    (e === smartAccountEntry ? signedEntry : e).toXDR("base64")
  );

  const res = await fetch(RELAYER_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ func: funcXdr, auth: authXdrs }),
  });
  const body = await res.json();

  if (body.success) {
    return { success: true, hash: body.hash };
  }
  return { success: false, error: body.error ?? "Relayer reported failure" };
}

/**
 * Attempt one agent-delegated guarded borrow. Returns a result object
 * instead of throwing or printing, so callers (the one-shot CLI, the
 * autopilot loop, the MCP server) can decide how to report it.
 *
 * @returns {Promise<{ success: boolean, hash?: string, error?: string, agentAddress: string }>}
 */
export async function attemptAgentBorrow({
  smartAccountAddress,
  agentSecret,
  borrowRuleId,
  poolRuleId,
  tokenRuleId,
  collateralAmountEth,
  borrowAmountUsdc,
}) {
  const agentKeypair = Keypair.fromSecret(agentSecret);
  const agentSigner = new Ed25519Signer(agentKeypair, ED25519_VERIFIER);
  const agentAddress = agentKeypair.publicKey();

  try {
    // Build the guarded_borrow call exactly like the frontend's typed
    // clients do (Client.from<T>() — see lib/stellar/priceGuardClient.ts
    // for the established pattern).
    const client = await Client.from({
      contractId: GUARDED_BORROW,
      networkPassphrase: NETWORK_PASSPHRASE,
      rpcUrl: RPC_URL,
      publicKey: SIMULATION_SOURCE,
    });

    const collateralRaw = BigInt(Math.round(Number(collateralAmountEth) * 1e7));
    const borrowRaw = BigInt(Math.round(Number(borrowAmountUsdc) * 1e7));

    const tx = await client.guarded_borrow({
      user: smartAccountAddress,
      collateral: { tag: "Eth", values: undefined },
      collateral_amount: collateralRaw,
      borrow_amount: borrowRaw,
    });

    // context_rule_ids must match, in order, the auth_contexts the
    // smart account's __check_auth will see for this call tree:
    // guarded_borrow itself, the nested pool.submit, and the nested
    // collateral-token transfer (see docs/ROADMAP.md Phase 5 for why
    // all three rules are required — confirmed by inspecting the real
    // simulated invocation tree, not assumed).
    const result = await signAndSubmitAgentTx(tx, agentSigner, [borrowRuleId, poolRuleId, tokenRuleId]);
    return { ...result, agentAddress };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      agentAddress,
    };
  }
}

/**
 * Attempt one agent-delegated repay and/or collateral withdrawal —
 * the other half of the loan lifecycle `attemptAgentBorrow` draws
 * down. Neither needs the price guard (both reduce risk rather than
 * create new borrow exposure), so this calls the private pool's own
 * `submit()` directly, bundled, same as the holder's own
 * `RepayPanel.tsx`.
 *
 * The real auth tree was confirmed by simulating this exact call and
 * inspecting its invocation tree directly, not assumed from the
 * borrow path: a bundled repay+withdraw request has exactly **two**
 * auth contexts — the `submit` call on the pool itself, and the
 * nested USDC `transfer` the repay leg triggers.
 * `WithdrawCollateral`'s underlying transfer moves the *pool's own*
 * custodied balance, not the smart account's, so it needs no
 * additional context of its own. If only a withdrawal is requested
 * (no repay), there is no USDC transfer at all, so only the pool
 * context applies — `contextRuleIds` is built to match whichever is
 * actually true for this call, not hardcoded.
 *
 * @returns {Promise<{ success: boolean, hash?: string, error?: string, agentAddress: string }>}
 */
export async function attemptAgentRepay({
  smartAccountAddress,
  agentSecret,
  poolRuleId,
  usdcRuleId,
  repayAmountUsdc = "0",
  withdrawAmountCollateral = "0",
  collateralAsset = "eth",
}) {
  const agentKeypair = Keypair.fromSecret(agentSecret);
  const agentSigner = new Ed25519Signer(agentKeypair, ED25519_VERIFIER);
  const agentAddress = agentKeypair.publicKey();

  try {
    const client = await Client.from({
      contractId: PRIVATE_BLEND_POOL,
      networkPassphrase: NETWORK_PASSPHRASE,
      rpcUrl: RPC_URL,
      publicKey: SIMULATION_SOURCE,
    });

    const repayRaw = BigInt(Math.round(Number(repayAmountUsdc) * 1e7));
    const withdrawRaw = BigInt(Math.round(Number(withdrawAmountCollateral) * 1e7));
    const collateralToken = collateralAsset === "btc" ? MOCK_BTC : MOCK_ETH;

    const requests = [];
    if (repayRaw > BigInt(0)) {
      requests.push({ address: MOCK_USDC, amount: repayRaw, request_type: REQUEST_TYPE_REPAY });
    }
    if (withdrawRaw > BigInt(0)) {
      requests.push({
        address: collateralToken,
        amount: withdrawRaw,
        request_type: REQUEST_TYPE_WITHDRAW_COLLATERAL,
      });
    }
    if (requests.length === 0) {
      return { success: false, error: "Nothing to repay or withdraw", agentAddress };
    }

    const tx = await client.submit({
      from: smartAccountAddress,
      spender: smartAccountAddress,
      to: smartAccountAddress,
      requests,
    });

    // Only a repay creates the nested USDC transfer context; a
    // withdraw-only call has just the one (pool) context.
    const contextRuleIds = repayRaw > BigInt(0) ? [poolRuleId, usdcRuleId] : [poolRuleId];

    const result = await signAndSubmitAgentTx(tx, agentSigner, contextRuleIds);
    return { ...result, agentAddress };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      agentAddress,
    };
  }
}
