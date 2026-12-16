/**
 * The real ask, not the smaller stepping stone: this calls
 * `guarded_borrow` itself — the actual product flow, price guard and
 * all — with `user` set to `pq-account`, authorized by nothing but
 * one ML-DSA-44 signature. `scripts/pq-account-demo.mjs` proved the
 * signing pipeline against a trivial `require_auth()` call first,
 * since that pipeline (custom `authorizeEntry` callback, no
 * smart-account-kit support for this account type) was the one
 * genuinely unverified risk; this reuses the exact same proven
 * pipeline against the real call.
 *
 * A TypeScript rewrite of the original `.mjs` version, specifically
 * to type the `guarded_borrow` call itself (`Client.from<T>()` with
 * `GuardedBorrowMethods` — see `lib/stellar/guardedBorrowClient.ts`
 * for why that's a hand-written interface, not a generated bindings
 * package) — a code-review question surfaced that the original had
 * no compile-time checking on this call at all. Run directly with
 * Node's native TypeScript support (confirmed: Node 24 strips types
 * without a separate loader); `import type` is erased entirely at
 * runtime, so the `@/`-style path alias the main app uses elsewhere
 * doesn't need to resolve here — only a real relative path does.
 *
 * Usage:
 *   node scripts/pq-account-borrow-demo.ts
 *
 * Pre-requisite (already done once): pq-account funded with 0.5 mock
 * ETH collateral — see docs/ROADMAP.md for the mint tx hash.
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
import { Client, type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import type { GuardedBorrowMethods, Positions } from "../lib/stellar/guardedBorrowClient.ts";

const RPC_URL = "https://soroban-testnet.stellar.org";
const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
const PQ_ACCOUNT = "CCO4JCJZOCR7GM23BQMMBHTUIVJKN22OLW35ZZAOQQ7HCZQW3W6YHOBA";
const GUARDED_BORROW = "CCFYS47WM5S746WEQL6HT7G5MMXKLNC6E753Q5JQB73FKV7OZYMSVFRR";

// Same reproducible seed as pq-account-demo.mjs / the deployed
// contract's constructor arg.
const SEED_HEX = "650acdfbfe828c65f1c4922e8a321de438e36baf810b0880932d4010038388ca";

function seedToPqKeypair() {
  const seed = Uint8Array.from(Buffer.from(SEED_HEX, "hex"));
  return ml_dsa44.keygen(seed);
}

const server = new rpc.Server(RPC_URL);

function deployerKeypair(): Keypair {
  const secret = execFileSync("stellar", ["keys", "secret", "beacon-dev-deployer"], {
    encoding: "utf8",
  }).trim();
  return Keypair.fromSecret(secret);
}

async function main() {
  const { secretKey } = seedToPqKeypair();
  const payer = deployerKeypair();

  const client = await Client.from<GuardedBorrowMethods>({
    contractId: GUARDED_BORROW,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: payer.publicKey(),
  });

  // Conservative relative to 0.5 ETH collateral (well under any
  // reasonable LTV/price-guard threshold), same scale as this
  // project's other test borrows.
  const collateralRaw = BigInt(5_000_000); // 0.5 ETH, 7 decimals
  const borrowRaw = BigInt(500_000_000); // 50 USDC, 7 decimals

  // Every argument here is now checked against the contract's real
  // signature at compile time — a typo in a key, or passing a string
  // where `bigint` is required, would fail to build, not just fail
  // at runtime like the original untyped `.mjs` version.
  const tx: AssembledTransaction<Positions> = await client.guarded_borrow({
    user: PQ_ACCOUNT,
    collateral: { tag: "Eth", values: undefined },
    collateral_amount: collateralRaw,
    borrow_amount: borrowRaw,
  });

  if (!tx.built) {
    throw new Error("AssembledTransaction has no built transaction after guarded_borrow()");
  }
  const op = tx.built.operations[0];
  if (op.type !== "invokeHostFunction") {
    throw new Error(`Unexpected operation type: ${op.type}`);
  }

  const authEntries = op.auth ?? [];
  console.log(`auth entries: ${authEntries.length}`);
  const pqAccountEntry = authEntries.find((e) => e.toXdrObject().credentials.type === 2);
  if (!pqAccountEntry) {
    throw new Error("No address-credentials auth entry found for pq-account");
  }

  const latestLedger = await server.getLatestLedger();
  const validUntilLedgerSeq = latestLedger.sequence + 100;

  const signedEntry = await authorizeEntry(
    pqAccountEntry,
    async (_preimage, payload) => {
      const sig = ml_dsa44.sign(payload, secretKey);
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
    console.log(`Simulation failed: ${sim.error}`);
    process.exit(1);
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
