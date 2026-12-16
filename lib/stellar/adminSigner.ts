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
export async function invokeAsAdmin(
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
