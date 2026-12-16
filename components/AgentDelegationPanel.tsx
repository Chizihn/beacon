"use client";

import { useEffect, useState } from "react";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { useWallet } from "@/components/WalletProvider";
import { getSmartAccountKit } from "@/lib/smartAccountKit";
import { TESTNET } from "@/lib/config";
import { recordActivity } from "@/lib/activityLog";
import { useTransactionResult } from "@/components/TransactionResultDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CheckIcon } from "lucide-react";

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
 * **Four rules, not one** — verified from OpenZeppelin's real
 * `do_check_auth` source, not assumed: every distinct contract call
 * in the authorized tree needs its OWN explicitly-chosen context
 * rule; there's no fallback where one matching rule covers the whole
 * tree. A bundled `guarded_borrow` → `pool.submit` → `token.transfer`
 * call has three such contexts for borrowing, so the agent needs a
 * rule for each: `guarded_borrow` and the pool (routing permissions
 * only, no policy — the agent is allowed to reach these call frames)
 * and the collateral token (where `SpendingLimitPolicy` does the
 * actual capping). The fourth rule is the repay side of the same
 * idea, symmetric rather than new: a bundled repay+withdraw call was
 * confirmed (by simulating it directly and inspecting the real
 * invocation tree, not assumed) to have exactly two auth contexts —
 * the pool call (reusing the same `agent-pool-call` rule above) and
 * the nested USDC transfer the repay leg triggers, needing its own
 * `SpendingLimitPolicy`-capped rule. Withdrawing collateral needs no
 * rule of its own: the pool's own balance decreases, not the smart
 * account's, so nothing beyond reaching the pool call is required.
 * Each rule lists the agent as its *only* signer, so no threshold
 * policy or co-signing is needed.
 */

// Fixed names chosen for the four rules at grant time (see
// `handleGrant`) — used again here to recognize an already-granted
// delegation by reading the chain, since `ruleIds` below is plain
// React state and does not survive a page refresh.
const RULE_NAME = {
  borrow: "agent-borrow-call",
  pool: "agent-pool-call",
  token: "agent-eth-cap",
  usdc: "agent-usdc-cap",
} as const;

// Labels for the step indicator, in the order each flow signs them —
// `handleGrant`'s order forward, `handleRevoke`'s reverse.
export const GRANT_STEP_LABELS = ["Borrow access", "Pool access", "Borrow cap", "Repay cap"] as const;
export const REVOKE_STEP_LABELS = ["Repay cap", "Borrow cap", "Pool access", "Borrow access"] as const;

/** Shows where a multi-passkey-prompt sequence actually is — a static
 * "Granting (4 transactions)…" label leaves the holder guessing how
 * much further a prompt-after-prompt flow goes. `current` is the step
 * presently awaiting (or just having cleared) its passkey prompt. */
export function StepIndicator({ steps, current }: { steps: readonly string[]; current: number }) {
  return (
    <ol className="flex flex-col gap-1.5 border border-border p-3">
      {steps.map((label, i) => {
        const step = i + 1;
        const done = step < current;
        const active = step === current;
        return (
          <li key={label} className="flex items-center gap-2 font-body text-sm">
            <span
              className={`flex size-5 shrink-0 items-center justify-center rounded-full border text-xs ${
                done
                  ? "border-guard-pass bg-guard-pass/10 text-guard-pass"
                  : active
                    ? "animate-pulse border-accent bg-accent/10 text-accent"
                    : "border-border text-muted-foreground"
              }`}
            >
              {done ? <CheckIcon className="size-3" /> : step}
            </span>
            <span className={active ? "text-foreground" : done ? "text-muted-foreground" : "text-muted-foreground"}>
              {label}
              {active && " — approve the passkey prompt…"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function AgentDelegationPanel() {
  const { contractId } = useWallet();
  const { showResult } = useTransactionResult();
  const [agentKeypair, setAgentKeypair] = useState<Keypair | null>(null);
  // Recovered from chain on mount when a delegation already exists but
  // its keypair wasn't generated this session — the public key is
  // visible in the rule's signer list; the secret never is (by design:
  // it's shown once, at grant time, same as a real agent would hold it
  // independently rather than the holder's browser keeping it around).
  const [recoveredAgentAddress, setRecoveredAgentAddress] = useState<string | null>(null);
  const [capAmount, setCapAmount] = useState("5");
  const [repayCapAmount, setRepayCapAmount] = useState("50");
  const [periodLedgers, setPeriodLedgers] = useState("17280"); // ~1 day at 5s/ledger
  const [ruleIds, setRuleIds] = useState<
    { borrow: number; pool: number; token: number; usdc: number } | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(Boolean(contractId));
  // 0 = idle; 1-4 = which passkey prompt is currently in flight — a
  // 4-prompt sequence with no feedback beyond a static button label
  // leaves the holder guessing how much further it goes.
  const [grantStep, setGrantStep] = useState(0);
  const [revokeStep, setRevokeStep] = useState(0);

  // On mount (and whenever the connected wallet changes), check the
  // chain for an already-active delegation rather than trusting only
  // in-memory state — a page refresh, or simply reconnecting, would
  // otherwise show "Not granted" for a delegation that's still live
  // and enforced on-chain.
  useEffect(() => {
    if (!contractId) return;
    let cancelled = false;
    (async () => {
      try {
        const kit = getSmartAccountKit();
        const rules = await kit.rules.list();
        const borrowRule = rules.find((r) => r.name === RULE_NAME.borrow);
        const poolRule = rules.find((r) => r.name === RULE_NAME.pool);
        const tokenRule = rules.find((r) => r.name === RULE_NAME.token);
        const usdcRule = rules.find((r) => r.name === RULE_NAME.usdc);
        if (cancelled) return;
        if (borrowRule && poolRule && tokenRule && usdcRule) {
          setRuleIds({ borrow: borrowRule.id, pool: poolRule.id, token: tokenRule.id, usdc: usdcRule.id });
          const signer = tokenRule.signers.find((s) => s.tag === "External");
          if (signer) {
            setRecoveredAgentAddress(StrKey.encodeEd25519PublicKey(Buffer.from(signer.values[1])));
          }
        } else {
          setRuleIds(null);
          setRecoveredAgentAddress(null);
        }
      } catch (err) {
        console.error("Failed to sync agent delegation state from chain", err);
      } finally {
        if (!cancelled) setIsSyncing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [contractId]);

  function generateAgentKey() {
    setAgentKeypair(Keypair.random());
    setRecoveredAgentAddress(null);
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
      setGrantStep(1);
      const borrowTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.guardedBorrow] },
        // Context rule names are capped at 20 UTF-8 bytes by the kit
        // (confirmed live — "agent-can-call-guarded-borrow" at 29
        // bytes was refused); kept consistent with the other two
        // rule names below.
        "agent-borrow-call",
        [agentSigner],
        new Map()
      );
      const borrowResult = await kit.signAndSubmitAdmin(borrowTx);
      if (!borrowResult.success) throw new Error(borrowResult.error?.message ?? "Rule 1 failed");

      setGrantStep(2);
      const poolTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.privateBlend.pool] },
        "agent-pool-call",
        [agentSigner],
        new Map()
      );
      const poolResult = await kit.signAndSubmitAdmin(poolTx);
      if (!poolResult.success) throw new Error(poolResult.error?.message ?? "Rule 2 failed");

      // The real cap: the only rule with a policy attached.
      // `kit.rules.add()` does NOT convert policy params to ScVal itself
      // (only `kit.policies.add()` does, internally, for an already-
      // existing rule) — confirmed from the kit's own source, not
      // assumed from its (stale) docs, which fails simulation with
      // "Error(Value, UnexpectedType)" if skipped: the contract gets a
      // generically-encoded map instead of the exact u32/i128 shape its
      // `install_params` struct expects. `kit.convertPolicyParams` is
      // the kit's own pre-conversion utility for exactly this case.
      const spendingLimitParams = kit.convertPolicyParams("spending_limit", {
        period_ledgers: Number(periodLedgers),
        spending_limit: capRaw,
      });
      setGrantStep(3);
      const tokenTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.mockTokens.eth] },
        "agent-eth-cap",
        [agentSigner],
        new Map([[TESTNET.smartAccount.spendingLimitPolicy, spendingLimitParams]])
      );
      const tokenResult = await kit.signAndSubmitAdmin(tokenTx);
      if (!tokenResult.success) throw new Error(tokenResult.error?.message ?? "Rule 3 failed");

      // The repay cap: symmetric to the borrow cap above, same
      // SpendingLimitPolicy, just scoped to the USDC token instead of
      // the collateral token — the agent can draw the credit line
      // down and pay it back, each bounded on-chain.
      const repayCapRaw = BigInt(Math.round(Number(repayCapAmount) * 1e7));
      const repaySpendingLimitParams = kit.convertPolicyParams("spending_limit", {
        period_ledgers: Number(periodLedgers),
        spending_limit: repayCapRaw,
      });
      setGrantStep(4);
      const usdcTx = await kit.rules.add(
        { tag: "CallContract", values: [TESTNET.contracts.mockTokens.usdc] },
        "agent-usdc-cap",
        [agentSigner],
        new Map([[TESTNET.smartAccount.spendingLimitPolicy, repaySpendingLimitParams]])
      );
      const usdcResult = await kit.signAndSubmitAdmin(usdcTx);
      if (!usdcResult.success) throw new Error(usdcResult.error?.message ?? "Rule 4 failed");

      setRuleIds({
        borrow: borrowTx.result.id,
        pool: poolTx.result.id,
        token: tokenTx.result.id,
        usdc: usdcTx.result.id,
      });
      showResult({
        success: true,
        title: "Agent delegation granted",
        description: `Borrow cap: ${capAmount} ETH. Repay cap: ${repayCapAmount} USDC.`,
        hash: usdcResult.hash,
      });
      recordActivity(contractId, {
        label: `Granted agent delegation (borrow cap ${capAmount} ETH, repay cap ${repayCapAmount} USDC)`,
        hash: usdcResult.hash,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed unexpectedly";
      showResult({ success: false, title: "Grant failed", description: message });
      recordActivity(contractId, {
        label: "Agent delegation grant attempt",
        success: false,
        detail: message,
      });
    } finally {
      setIsSubmitting(false);
      setGrantStep(0);
    }
  }

  async function handleRevoke() {
    if (!contractId || !ruleIds) return;
    setIsSubmitting(true);
    try {
      const kit = getSmartAccountKit();
      let lastHash: string | undefined;
      const idsInOrder = [ruleIds.usdc, ruleIds.token, ruleIds.pool, ruleIds.borrow];
      for (let i = 0; i < idsInOrder.length; i++) {
        setRevokeStep(i + 1);
        const id = idsInOrder[i];
        const tx = await kit.rules.remove(id);
        const result = await kit.signAndSubmitAdmin(tx);
        if (!result.success) throw new Error(result.error?.message ?? `Revoking rule ${id} failed`);
        lastHash = result.hash;
      }
      setRuleIds(null);
      setAgentKeypair(null);
      setRecoveredAgentAddress(null);
      showResult({
        success: true,
        title: "Agent delegation revoked",
        hash: lastHash,
      });
      recordActivity(contractId, {
        label: "Revoked agent delegation",
        hash: lastHash,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed unexpectedly";
      showResult({ success: false, title: "Revoke failed", description: message });
      recordActivity(contractId, {
        label: "Agent delegation revoke attempt",
        success: false,
        detail: message,
      });
    } finally {
      setIsSubmitting(false);
      setRevokeStep(0);
    }
  }

  if (!contractId) return null;

  const activeAgentAddress = agentKeypair?.publicKey() ?? recoveredAgentAddress;

  return (
    <div className="flex w-full max-w-2xl flex-col gap-3 border border-border p-5">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg uppercase tracking-wide">Agent delegation</span>
        <Badge variant={ruleIds !== null ? "secondary" : "outline"} className="font-data">
          {isSyncing
            ? "Checking chain…"
            : ruleIds !== null
              ? `Active · rules #${ruleIds.borrow},${ruleIds.pool},${ruleIds.token},${ruleIds.usdc}`
              : "Not granted"}
        </Badge>
      </div>
      <p className="font-body text-sm text-muted-foreground">
        Let a second key borrow on your behalf and pay it back, each capped
        to a maximum amount — the guard still runs on every borrow, and
        neither cap is a setting the agent could ignore.
      </p>
      <p className="font-body text-xs text-muted-foreground">
        Example: a treasury bot that tops up USDC automatically whenever
        it&apos;s needed, and pays the debt back down just as
        automatically when funds allow — on its own schedule, no one
        unlocking a passkey either way. Both caps are enforced by the
        contract itself, not a setting the agent could ignore.
      </p>

      {isSyncing ? (
        <div className="h-9 w-40 animate-pulse rounded-md bg-muted" />
      ) : (
        <>
          {!activeAgentAddress && ruleIds === null && (
            <Button variant="outline" size="lg" onClick={generateAgentKey}>
              Generate an agent key
            </Button>
          )}

          {activeAgentAddress && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <Label>Agent public key</Label>
                <code className="break-all font-data text-xs text-muted-foreground">
                  {activeAgentAddress}
                </code>
              </div>
              {/* Demo-only convenience: a real agent would hold its own
                  secret independently and never show it to the holder's
                  browser. Shown here only so this one can be handed to
                  scripts/agent-borrow.mjs or scripts/agent-repay.mjs to
                  test the headless signing flow — see docs/ROADMAP.md
                  Phase 5. Only available right after generating the key
                  this session: it's never persisted anywhere, so a page
                  refresh can recover the rule IDs and the agent's public
                  key from chain, but not this — same as a real agent,
                  whose secret the holder's browser was never meant to
                  keep holding onto. */}
              {agentKeypair && (
                <div className="flex flex-col gap-1">
                  <Label>Agent secret (demo only — hand to scripts/agent-borrow.mjs or scripts/agent-repay.mjs)</Label>
                  <code className="break-all font-data text-xs text-guard-fail">
                    {agentKeypair.secret()}
                  </code>
                </div>
              )}
              {!agentKeypair && ruleIds !== null && (
                <p className="font-body text-xs text-muted-foreground">
                  Delegation recovered from chain. Its secret was only ever
                  shown once, at grant time, and isn&apos;t recoverable here —
                  revoke and re-grant if you need it again.
                </p>
              )}
            </div>
          )}

          {agentKeypair && ruleIds === null && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="cap-amount">Borrow cap (ETH)</Label>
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
                <Label htmlFor="repay-cap-amount">Repay cap (USDC)</Label>
                <Input
                  id="repay-cap-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={repayCapAmount}
                  onChange={(e) => setRepayCapAmount(e.target.value)}
                  className="font-data"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="period-ledgers">Period (ledgers, both caps)</Label>
                <Input
                  id="period-ledgers"
                  type="number"
                  min="1"
                  value={periodLedgers}
                  onChange={(e) => setPeriodLedgers(e.target.value)}
                  className="font-data"
                />
              </div>
              <Button disabled={isSubmitting} className="p-4" onClick={handleGrant}>
                {isSubmitting ? "Granting (4 transactions)…" : "Grant delegation"}
              </Button>
              {grantStep > 0 && <StepIndicator steps={GRANT_STEP_LABELS} current={grantStep} />}
            </>
          )}

          {ruleIds !== null && (
            <>
              <Button variant="destructive" disabled={isSubmitting} onClick={handleRevoke}>
                {isSubmitting ? "Revoking (4 transactions)…" : "Revoke delegation"}
              </Button>
              {revokeStep > 0 && <StepIndicator steps={REVOKE_STEP_LABELS} current={revokeStep} />}
            </>
          )}
        </>
      )}
    </div>
  );
}
