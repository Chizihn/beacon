/**
 * Core logic for an agent-side headless guarded borrow (Phase 5 — see
 * docs/ROADMAP.md and docs/ARCHITECTURE.md). Extracted from
 * `scripts/agent-borrow.mjs` so both the one-shot CLI script and
 * `scripts/agent-autopilot.mjs` (repeated ticks) share the exact same
 * proven path instead of two copies drifting apart.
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
export const RELAYER_URL = "http://localhost:3000/api/relayer";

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
 * Attempt one agent-delegated guarded borrow. Returns a result object
 * instead of throwing or printing, so callers (the one-shot CLI, the
 * autopilot loop) can decide how to report it.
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
    // 1. Build the guarded_borrow call exactly like the frontend's
    // typed clients do (Client.from<T>() — see
    // lib/stellar/priceGuardClient.ts for the established pattern).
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

    // 2. Pull the raw, unsigned auth entry for the smart account out
    // of the simulated (but not yet sent) transaction.
    const op = tx.built.operations[0];
    if (op.type !== "invokeHostFunction") {
      return { success: false, error: `Unexpected operation type: ${op.type}`, agentAddress };
    }
    const authEntries = op.auth ?? [];
    // `.toXdrObject()` returns a plain JS object, not an XDR class
    // with accessor methods (confirmed by inspection, not assumed) —
    // `credentials.type === 2` is the Address/AddressV2 variant.
    const smartAccountEntry = authEntries.find((e) => e.toXdrObject().credentials.type === 2);
    if (!smartAccountEntry) {
      return {
        success: false,
        error: "No Address-credentials auth entry found for the smart account",
        agentAddress,
      };
    }

    // 3. Sign it headlessly with just the agent's Ed25519 key — no
    // browser, no WebAuthn. context_rule_ids must match, in order,
    // the auth_contexts the smart account's __check_auth will see:
    // guarded_borrow itself, the nested pool.submit, and the nested
    // collateral-token transfer (see docs/ROADMAP.md Phase 5 for why
    // all three rules are required).
    const latestLedger = await server.getLatestLedger();
    const signedEntry = await signAuthEntryWithSigners(smartAccountEntry, [agentSigner], {
      networkPassphrase: NETWORK_PASSPHRASE,
      authDigestScheme: KNOWN_AUTH_DIGEST_SCHEMES[ACCOUNT_WASM_HASH],
      contextRuleIds: [borrowRuleId, poolRuleId, tokenRuleId],
      expiration: latestLedger.sequence + 100,
    });

    // 4. Submit through the relayer exactly like the frontend would —
    // func + auth XDR, fee-sponsored, no XLM needed from the agent.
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
      return { success: true, hash: body.hash, agentAddress };
    }
    return { success: false, error: body.error ?? "Relayer reported failure", agentAddress };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
      agentAddress,
    };
  }
}
