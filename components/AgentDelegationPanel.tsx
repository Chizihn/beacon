"use client";

import { useState } from "react";
import { Keypair } from "@stellar/stellar-sdk";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { getSmartAccountKit } from "@/lib/smartAccountKit";
import { TESTNET } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

/**
 * Agent-delegated guarded borrow (the "spicy" addition — see
 * docs/ARCHITECTURE.md and docs/ROADMAP.md Phase 5).
 *
 * Grants a second ("agent") signer a capped right to move the
 * holder's collateral token, using OpenZeppelin's real, audited
 * SpendingLimitPolicy rather than a new, untested policy contract.
 *
 * The agent signer is registered as an **External** (Ed25519) signer
 * — `createEd25519Signer`, verified through the already-configured
 * `ed25519VerifierAddress` — not a `Delegated` signer. `Delegated`
 * authentication needs a hand-built nested authorization entry that
 * simulation doesn't produce (see docs/RESEARCH.md); `External`
 * signers go through the kit's normal simulate-then-sign flow, same
 * mechanism as a passkey, just headless (`Ed25519Signer` +
 * `signAuthEntryWithSigners()` — built for exactly this: "an agent
 * that holds an Ed25519 key," per the kit's own docs).
 *
 * **Three rules, not one** — verified from OpenZeppelin's real
 * `do_check_auth` source, not assumed: every distinct contract call
 * in the authorized tree needs its OWN explicitly-chosen context
 * rule; there's no fallback where one matching rule covers the whole
 * tree. A bundled `guarded_borrow` → `pool.submit` → `token.transfer`
 * call has three such contexts, so the agent needs a rule for each:
 * `guarded_borrow` and the pool (routing permissions only, no
 * policy — the agent is allowed to reach these call frames) and the
 * collateral token (where `SpendingLimitPolicy` does the actual
 * capping). Each rule lists the agent as its *only* signer, so no
 * threshold policy or co-signing is needed.
 */
export function AgentDelegationPanel() {
  const { contractId } = useWallet();
  const [agentKeypair, setAgentKeypair] = useState<Keypair | null>(null);
  const [capAmount, setCapAmount] = useState("5");
  const [periodLedgers, setPeriodLedgers] = useState("17280"); // ~1 day at 5s/ledger
  const [ruleIds, setRuleIds] = useState<{ borrow: number; pool: number; token: number } | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  function generateAgentKey() {
    setAgentKeypair(Keypair.random());
    setRuleIds(null);
  }

  async function handleGrant() {
    if (!contractId || !agentKeypair) return;
    setIsSubmitting(true);
    try {
      const kit = getSmartAccountKit();
      const { createEd25519Signer } = await import("smart-account-kit");
      const agentSigner = createEd25519Signer(
        TESTNET.smartAccount.ed25519VerifierAddress,
        agentKeypair.rawPublicKey()
      );
      const capRaw = BigInt(Math.round(Number(capAmount) * 1e7));

      // Routing rules: let the agent reach these call frames at all.
      // No policy — the real cap is enforced at the token-rule below.
      const borrowTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.guardedBorrow] },
        "agent-can-call-guarded-borrow",
        [agentSigner],
        new Map()
      );
      const borrowResult = await kit.signAndSubmitAdmin(borrowTx);
      if (!borrowResult.success) throw new Error(borrowResult.error?.message ?? "Rule 1 failed");

      const poolTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.privateBlend.pool] },
        "agent-can-call-pool",
        [agentSigner],
        new Map()
      );
      const poolResult = await kit.signAndSubmitAdmin(poolTx);
      if (!poolResult.success) throw new Error(poolResult.error?.message ?? "Rule 2 failed");

      // The real cap: the only rule with a policy attached.
      const tokenTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.mockTokens.eth] },
        "agent-eth-cap",
        [agentSigner],
        new Map([
          [
            TESTNET.smartAccount.spendingLimitPolicy,
            { period_ledgers: Number(periodLedgers), spending_limit: capRaw },
          ],
        ])
      );
      const tokenResult = await kit.signAndSubmitAdmin(tokenTx);
      if (!tokenResult.success) throw new Error(tokenResult.error?.message ?? "Rule 3 failed");

      setRuleIds({
        borrow: borrowTx.result.id,
        pool: poolTx.result.id,
        token: tokenTx.result.id,
      });
      toast.success("Agent delegation granted", { description: tokenResult.hash });
    } catch (err) {
      toast.error("Grant failed", {
        description: err instanceof Error ? err.message : "Failed unexpectedly",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRevoke() {
    if (!contractId || !ruleIds) return;
    setIsSubmitting(true);
    try {
      const kit = getSmartAccountKit();
      for (const id of [ruleIds.token, ruleIds.pool, ruleIds.borrow]) {
        const tx = await kit.rules.remove(id);
        const result = await kit.signAndSubmitAdmin(tx);
        if (!result.success) throw new Error(result.error?.message ?? `Revoking rule ${id} failed`);
      }
      setRuleIds(null);
      toast.success("Agent delegation revoked");
    } catch (err) {
      toast.error("Revoke failed", {
        description: err instanceof Error ? err.message : "Failed unexpectedly",
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!contractId) return null;

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3 border border-border p-5">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg uppercase tracking-wide">Agent delegation</span>
        <Badge variant={ruleIds !== null ? "secondary" : "outline"} className="font-data">
          {ruleIds !== null ? `Active · rules #${ruleIds.borrow},${ruleIds.pool},${ruleIds.token}` : "Not granted"}
        </Badge>
      </div>
      <p className="font-body text-sm text-muted-foreground">
        Let a second key borrow on your behalf, capped to a maximum amount of
        ETH it can move as collateral — the guard still runs on every call.
      </p>

      {!agentKeypair ? (
        <Button variant="outline" onClick={generateAgentKey}>
          Generate an agent key
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col gap-1">
            <Label>Agent public key</Label>
            <code className="break-all font-data text-xs text-muted-foreground">
              {agentKeypair.publicKey()}
            </code>
          </div>
          {/* Demo-only convenience: a real agent would hold its own
              secret independently and never show it to the holder's
              browser. Shown here only so this one can be handed to
              scripts/agent-borrow.mjs to test the headless signing
              flow — see docs/ROADMAP.md Phase 5. */}
          <div className="flex flex-col gap-1">
            <Label>Agent secret (demo only — hand to scripts/agent-borrow.mjs)</Label>
            <code className="break-all font-data text-xs text-guard-fail">
              {agentKeypair.secret()}
            </code>
          </div>
        </div>
      )}

      {agentKeypair && ruleIds === null && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cap-amount">Cap (ETH)</Label>
            <Input
              id="cap-amount"
              type="number"
              min="0"
              step="0.01"
              value={capAmount}
              onChange={(e) => setCapAmount(e.target.value)}
              className="font-data"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="period-ledgers">Period (ledgers)</Label>
            <Input
              id="period-ledgers"
              type="number"
              min="1"
              value={periodLedgers}
              onChange={(e) => setPeriodLedgers(e.target.value)}
              className="font-data"
            />
          </div>
          <Button disabled={isSubmitting} onClick={handleGrant}>
            {isSubmitting ? "Granting (3 transactions)…" : "Grant delegation"}
          </Button>
        </>
      )}

      {ruleIds !== null && (
        <Button variant="destructive" disabled={isSubmitting} onClick={handleRevoke}>
          {isSubmitting ? "Revoking…" : "Revoke delegation"}
        </Button>
      )}
    </div>
  );
}
