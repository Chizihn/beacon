#!/usr/bin/env node
/**
 * Agent-side headless guarded borrow (Phase 5 — see docs/ROADMAP.md
 * and docs/ARCHITECTURE.md). Run this AFTER a holder has granted a
 * delegation via the browser UI (AgentDelegationPanel) — this script
 * only plays the agent's half.
 *
 * No browser, no WebAuthn: the agent signs with nothing but its own
 * Ed25519 secret key, via smart-account-kit's `signAuthEntryWithSigners`
 * — built for exactly this ("an agent that holds an Ed25519 key"),
 * confirmed from the kit's own source rather than assumed.
 *
 * Usage:
 *   node scripts/agent-borrow.mjs <smartAccountAddress> <agentSecret> \
 *     <borrowRuleId> <poolRuleId> <tokenRuleId> \
 *     [collateralAmountEth] [borrowAmountUsdc]
 */
import { Client } from "@stellar/stellar-sdk/contract";
import { Keypair, rpc } from "@stellar/stellar-sdk";
import {
  Ed25519Signer,
  signAuthEntryWithSigners,
  KNOWN_AUTH_DIGEST_SCHEMES,
} from "smart-account-kit";

const RPC_URL = "https://soroban-testnet.stellar.org";
const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
const ED25519_VERIFIER = "CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4";
const ACCOUNT_WASM_HASH = "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1";
const GUARDED_BORROW = "CCFYS47WM5S746WEQL6HT7G5MMXKLNC6E753Q5JQB73FKV7OZYMSVFRR";
const RELAYER_URL = "http://localhost:3000/api/relayer";

const [
  smartAccountAddress,
  agentSecret,
  borrowRuleIdStr,
  poolRuleIdStr,
  tokenRuleIdStr,
  collateralAmountEth = "0.5",
  borrowAmountUsdc = "10",
] = process.argv.slice(2);

if (!smartAccountAddress || !agentSecret || !borrowRuleIdStr || !poolRuleIdStr || !tokenRuleIdStr) {
  console.error(
    "Usage: node scripts/agent-borrow.mjs <smartAccountAddress> <agentSecret> <borrowRuleId> <poolRuleId> <tokenRuleId> [collateralEth] [borrowUsdc]"
  );
  process.exit(1);
}

const borrowRuleId = Number(borrowRuleIdStr);
const poolRuleId = Number(poolRuleIdStr);
const tokenRuleId = Number(tokenRuleIdStr);

const server = new rpc.Server(RPC_URL);
const agentKeypair = Keypair.fromSecret(agentSecret);
const agentSigner = new Ed25519Signer(agentKeypair, ED25519_VERIFIER);

console.log("Agent address:", agentKeypair.publicKey());
console.log("Smart account:", smartAccountAddress);

// 1. Build the guarded_borrow call exactly like the frontend's typed
// clients do (Client.from<T>() — see lib/stellar/priceGuardClient.ts
// for the established pattern). `publicKey` here is the TRANSACTION's
// classic G-address source for simulation/building only — it must be
// a funded account, NOT the smart account's own C-address (which is
// a contract, not a keypair; passing it here fails decoding it as an
// Ed25519 public key). The real on-chain fee payer is the relayer's
// own account on actual submission below; this is just scaffolding
// to get a valid, buildable transaction to simulate against.
const SIMULATION_SOURCE = "GDIZSY6ABRFLY6WILU3PJDVGJLK66DSNCI6VR52HREN7KF5YHKDQDR4T";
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

console.log("Simulated. Addresses still needing signature:", tx.needsNonInvokerSigningBy());

// 2. Pull the raw, unsigned auth entry for the smart account out of
// the simulated (but not yet sent) transaction.
const op = tx.built.operations[0];
if (op.type !== "invokeHostFunction") {
  throw new Error(`Unexpected operation type: ${op.type}`);
}
const authEntries = op.auth ?? [];
console.log("Auth entries:", authEntries.length);
// `.toXdrObject()` returns a plain JS object, not an XDR class with
// accessor methods (confirmed by inspection, not assumed) —
// `credentials.type === 2` is the Address/AddressV2 variant (as
// opposed to source-account credentials).
const smartAccountEntry = authEntries.find((e) => e.toXdrObject().credentials.type === 2);
if (!smartAccountEntry) {
  throw new Error("No Address-credentials auth entry found for the smart account");
}

// 3. Sign it headlessly with just the agent's Ed25519 key — no
// browser, no WebAuthn. context_rule_ids must match, in order, the
// auth_contexts the smart account's __check_auth will see for this
// call tree: guarded_borrow itself, the nested pool.submit, and the
// nested collateral-token transfer (see docs/ROADMAP.md Phase 5 for
// why all three rules are required).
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
const authXdrs = authEntries.map((e) => (e === smartAccountEntry ? signedEntry : e).toXDR("base64"));

console.log("Submitting via relayer...");
const res = await fetch(RELAYER_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ func: funcXdr, auth: authXdrs }),
});
const body = await res.json();
console.log("HTTP", res.status, JSON.stringify(body, null, 2));
