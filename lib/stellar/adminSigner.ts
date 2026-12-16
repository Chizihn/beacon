import "server-only";
import { Contract, Keypair, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { TESTNET } from "@/lib/config";

/**
 * A real server-side signer for `beacon-blend-admin` — the admin of
 * the price-guard contract and the issuer of the mock ETH/BTC/USDC
 * tokens. Replaces an earlier version that shelled out to the local
 * `stellar` CLI with a locally-configured identity: that only ever
 * worked on a dev machine, and broke outright once this app was
 * actually deployed (`spawn stellar ENOENT` on Vercel — confirmed
 * live, not assumed). This builds, simulates, signs and submits
 * directly via `@stellar/stellar-sdk`, the same way `lib/relayer.ts`
 * already does for the relayer's own key.
 *
 * Every call shares one account (`beacon-blend-admin`) and its one
 * sequence number, fetched fresh per call with no coordination — two
 * concurrent calls (the faucet's own ETH/BTC mints, or two visitors
 * clicking "simulate an oracle attack" at once) would both read the
 * same sequence number and race, one of them failing with
 * `tx_bad_seq`. A real bug, caught by code review rather than hit
 * live. Fixed with a simple in-process queue serializing every call
 * through this one function — the same single-funded-account
 * limitation `lib/relayer.ts` already states plainly for the relayer
 * (fine at hackathon-demo traffic within one warm server instance;
 * not a guarantee across genuinely concurrent serverless instances,
 * which would need a real distributed lock).
 */

function getAdminKeypair(): Keypair {
  const secret = process.env.GUARD_ADMIN_SECRET;
  if (!secret) {
    throw new Error(
      "GUARD_ADMIN_SECRET is not set — see .env.local.example. This must never be a NEXT_PUBLIC_ var."
    );
  }
  return Keypair.fromSecret(secret);
}

const server = new rpc.Server(TESTNET.rpcUrl);

/**
 * Invokes `method` on `contractId` as `beacon-blend-admin`, paying
 * its own fee and signing the envelope directly (a plain G-address
 * principal, so a tx-envelope signature is all `require_auth()`
 * inside the call needs — no separate Soroban auth entry to build).
 */
let adminQueue: Promise<unknown> = Promise.resolve();

export function invokeAsAdmin(contractId: string, method: string, args: xdr.ScVal[]): Promise<string> {
  const run = adminQueue.then(() => invokeAsAdminNow(contractId, method, args));
  // Swallow the error here so one failed call doesn't permanently
  // wedge the queue for every call after it — the real error still
  // reaches this call's own caller via `run`, unaffected.
  adminQueue = run.catch(() => undefined);
  return run;
}

async function invokeAsAdminNow(
  contractId: string,
  method: string,
  args: xdr.ScVal[]
): Promise<string> {
  const admin = getAdminKeypair();
  const account = await server.getAccount(admin.publicKey());
  const contract = new Contract(contractId);

  const builtTx = new TransactionBuilder(account, {
    fee: "10000000",
    networkPassphrase: TESTNET.networkPassphrase,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();

  const sim = await server.simulateTransaction(builtTx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`Simulation failed: ${sim.error}`);
  }

  const assembledTx = rpc.assembleTransaction(builtTx, sim).build();
  assembledTx.sign(admin);

  const sendResult = await server.sendTransaction(assembledTx);
  if (sendResult.status === "ERROR") {
    throw new Error(`sendTransaction failed: ${JSON.stringify(sendResult.errorResult)}`);
  }

  let getResult = await server.getTransaction(sendResult.hash);
  const deadline = Date.now() + 30_000;
  while (getResult.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for transaction confirmation");
    await new Promise((r) => setTimeout(r, 1500));
    getResult = await server.getTransaction(sendResult.hash);
  }

  if (getResult.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`Transaction failed with status: ${getResult.status}`);
  }

  return sendResult.hash;
}
