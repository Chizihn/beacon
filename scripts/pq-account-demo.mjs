/**
 * Live proof that `contracts/contracts/pq-account` genuinely works as
 * a Soroban custom account: its *entire* authorization is one
 * ML-DSA-44 signature — no passkey, no Ed25519, nowhere in the path.
 *
 * Calls `pq-protected.protected(pq_account)`, which does
 * `account.require_auth()` — the standard Soroban way to force a real
 * authorization check, same pattern as soroban-sdk's own official
 * `CustomAccountInterface` doc example's `Protected` contract.
 *
 * The one genuinely novel piece: `smart-account-kit` has no idea this
 * account type exists, so its signing helpers can't be used here.
 * Instead this drives `@stellar/stellar-sdk`'s own generic
 * `authorizeEntry(entry, signer, validUntilLedgerSeq,
 * networkPassphrase, forAddress)` — confirmed by reading its real
 * source (lib/cjs/base/auth.js) — with a signer *callback* that
 * returns `{ signatureScVal }` directly, bypassing `authorizeEntry`'s
 * own Ed25519-only verification path entirely. `authorizeEntry`
 * builds the exact same preimage/hash the host computes
 * (`buildAuthorizationEntryPreimage` + sha256), so the 32-byte
 * `payload` it hands the callback *is* the `signature_payload: Hash<32>`
 * the contract's `__check_auth` receives — sign that directly with
 * ML-DSA, no reimplementation of Soroban's hashing needed.
 *
 * Usage:
 *   node scripts/pq-account-demo.mjs valid      # should succeed
 *   node scripts/pq-account-demo.mjs tampered   # should fail at simulation
 */
import { execFileSync } from "node:child_process";
import { ml_dsa44 } from "@noble/post-quantum/ml-dsa.js";
import {
  Keypair,
  Operation,
  TransactionBuilder,
  xdr,
  rpc,
  authorizeEntry,
} from "@stellar/stellar-sdk";
import { Client } from "@stellar/stellar-sdk/contract";

const RPC_URL = "https://soroban-testnet.stellar.org";
const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
const PQ_ACCOUNT = "CCO4JCJZOCR7GM23BQMMBHTUIVJKN22OLW35ZZAOQQ7HCZQW3W6YHOBA";
const PQ_PROTECTED = "CC5FFNPEZXJLR2XCKM6W3ZVIC7CGV5WHLXSBKTAN6K5IHOIIEIORTMWJ";

// The exact same real ML-DSA-44 keypair this contract was deployed
// with (deterministically re-derived from a fixed 32-byte seed, so
// the secret key never has to be pasted into this file as raw hex).
const SEED_HEX = "650acdfbfe828c65f1c4922e8a321de438e36baf810b0880932d4010038388ca";

function seedToPqKeypair() {
  const seed = Uint8Array.from(Buffer.from(SEED_HEX, "hex"));
  return ml_dsa44.keygen(seed);
}

const server = new rpc.Server(RPC_URL);

function deployerKeypair() {
  const secret = execFileSync("stellar", ["keys", "secret", "beacon-dev-deployer"], {
    encoding: "utf8",
  }).trim();
  return Keypair.fromSecret(secret);
}

async function main() {
  const mode = process.argv[2] === "tampered" ? "tampered" : "valid";
  const { secretKey, publicKey } = seedToPqKeypair();
  console.log(`Mode: ${mode}`);
  console.log(`pq-account:   ${PQ_ACCOUNT}`);
  console.log(`pq-protected: ${PQ_PROTECTED}`);

  const payer = deployerKeypair();

  const client = await Client.from({
    contractId: PQ_PROTECTED,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: payer.publicKey(),
  });

  // `protected` is a JS reserved word, so the generated client renames
  // the method to `protected_` (confirmed by inspecting the client's
  // own keys, not assumed from the contract function's name).
  const tx = await client.protected_({ account: PQ_ACCOUNT });
  const op = tx.built.operations[0];
  if (op.type !== "invokeHostFunction") {
    throw new Error(`Unexpected operation type: ${op.type}`);
  }

  const authEntries = op.auth ?? [];
  // `.toXdrObject()` returns a plain JS object, not an XDR class with
  // accessor methods (same finding already established for this
  // codebase's agent-delegation code) — `credentials.type === 2` is
  // the Address/AddressV2 variant, confirmed here by direct
  // inspection for this specific call (one entry, addressV2).
  const pqAccountEntry = authEntries.find((e) => e.toXdrObject().credentials.type === 2);
  if (!pqAccountEntry) {
    throw new Error("No address-credentials auth entry found for pq-account");
  }

  const latestLedger = await server.getLatestLedger();
  const validUntilLedgerSeq = latestLedger.sequence + 100;

  const signedEntry = await authorizeEntry(
    pqAccountEntry,
    async (_preimage, payload) => {
      // `payload` is the exact 32-byte hash the host will pass as
      // `signature_payload: Hash<32>` to `__check_auth` — sign it
      // directly with ML-DSA; for the "tampered" demo, flip a bit in
      // an otherwise-real signature to prove the contract rejects it.
      const sig = ml_dsa44.sign(payload, secretKey);
      if (mode === "tampered") sig[0] ^= 0xff;
      return { signatureScVal: xdr.ScVal.scvBytes(Buffer.from(sig)) };
    },
    validUntilLedgerSeq,
    NETWORK_PASSPHRASE,
    PQ_ACCOUNT
  );

  const funcXdr = op.func.toXDR("base64");
  const authXdrs = authEntries.map((e) =>
    (e === pqAccountEntry ? xdr.SorobanAuthorizationEntry.fromXDR(signedEntry.toXDR()) : e).toXDR(
      "base64"
    )
  );

  const account = await server.getAccount(payer.publicKey());
  const hostFunction = xdr.HostFunction.fromXDR(funcXdr, "base64");
  const signedAuthEntries = authXdrs.map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, "base64"));

  const builtTx = new TransactionBuilder(account, {
    fee: "10000000",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunction, auth: signedAuthEntries }))
    .setTimeout(60)
    .build();

  const sim = await server.simulateTransaction(builtTx);
  if (rpc.Api.isSimulationError(sim)) {
    console.log(`Simulation failed (expected for "tampered"): ${sim.error}`);
    process.exit(mode === "tampered" ? 0 : 1);
  }

  const assembledTx = rpc.assembleTransaction(builtTx, sim).build();
  assembledTx.sign(payer);

  const sendResult = await server.sendTransaction(assembledTx);
  if (sendResult.status === "ERROR") {
    console.log(`sendTransaction failed: ${JSON.stringify(sendResult.errorResult)}`);
    process.exit(1);
  }

  console.log(`Submitted: ${sendResult.hash}`);
  let getResult = await server.getTransaction(sendResult.hash);
  const deadline = Date.now() + 30_000;
  while (getResult.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for confirmation");
    await new Promise((r) => setTimeout(r, 1500));
    getResult = await server.getTransaction(sendResult.hash);
  }

  console.log(`Status: ${getResult.status}`);
  if (getResult.status === rpc.Api.GetTransactionStatus.SUCCESS) {
    console.log(`Confirmed: https://stellar.expert/explorer/testnet/tx/${sendResult.hash}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
