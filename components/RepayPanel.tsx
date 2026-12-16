"use client";

import { useEffect, useState } from "react";
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { useWallet } from "@/components/WalletProvider";
import { getSmartAccountKit } from "@/lib/smartAccountKit";
import { TESTNET } from "@/lib/config";
import { recordActivity } from "@/lib/activityLog";
import { useTransactionResult } from "@/components/TransactionResultDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

type SupportedAsset = "eth" | "btc";

// Confirmed from Blend's real pool source (blend-capital/blend-contracts-v2,
// pool/src/pool/actions.rs's RequestType enum), not guessed.
const REQUEST_TYPE_REPAY = 5;
const REQUEST_TYPE_WITHDRAW_COLLATERAL = 3;

function toRawAmount(decimalAmount: string): bigint {
  const value = Number(decimalAmount);
  if (!Number.isFinite(value) || value <= 0) return BigInt(0);
  return BigInt(Math.round(value * 1e7));
}

function formatAmount(raw: string | undefined): string {
  if (!raw) return "0";
  return (Number(BigInt(raw)) / 1e7).toLocaleString(undefined, { maximumFractionDigits: 4 });
}

/** Raw i128 string -> a plain decimal string suitable for filling a
 * number input directly (no thousands separators, which `<input
 * type="number">` rejects, unlike `formatAmount`'s display-only
 * locale formatting). */
function rawToInputValue(raw: string | undefined): string {
  if (!raw || raw === "0") return "0";
  return (Number(BigInt(raw)) / 1e7).toString();
}

/**
 * Supplying collateral and borrowing was always only half the loan
 * lifecycle — this closes the other half: paying debt back and
 * pulling collateral back out. Neither needs the price guard (both
 * reduce risk rather than create new borrow exposure), so this calls
 * the private pool's own `submit()` directly, bundled into one atomic
 * request array, the same "one call, not two" spirit as
 * `guarded_borrow` itself.
 *
 * `kit.execute()` forwards args as opaque `Val`s with no per-argument
 * spec — the exact bug `BorrowPanel.tsx` already hit and fixed — so
 * every `ScVal` here is pre-built by hand too, including the
 * `{address, amount, request_type}` request struct, whose map keys
 * must be in alphabetical order (confirmed Soroban convention, same
 * one already noted in `AgentDelegationPanel.tsx`'s own comment on
 * `SpendingLimitPolicy`'s params).
 */
export function RepayPanel() {
  const { contractId } = useWallet();
  const { showResult } = useTransactionResult();
  const [asset, setAsset] = useState<SupportedAsset>("eth");
  const [repayAmount, setRepayAmount] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [debt, setDebt] = useState<string | undefined>(undefined);
  const [collateral, setCollateral] = useState<string | undefined>(undefined);
  const [loadingPosition, setLoadingPosition] = useState(true);

  useEffect(() => {
    if (!contractId) return;
    let cancelled = false;
    fetch(`/api/positions/${contractId}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled || json.error) return;
        const collateralToken = asset === "eth" ? TESTNET.contracts.mockTokens.eth : TESTNET.contracts.mockTokens.btc;
        setDebt(json.position?.liabilities?.[TESTNET.contracts.mockTokens.usdc]);
        setCollateral(json.position?.collateral?.[collateralToken]);
      })
      .finally(() => {
        if (!cancelled) setLoadingPosition(false);
      });
    return () => {
      cancelled = true;
    };
  }, [contractId, asset]);

  async function handleSubmit() {
    if (!contractId) return;
    const repayRaw = toRawAmount(repayAmount);
    const withdrawRaw = toRawAmount(withdrawAmount);
    if (repayRaw === BigInt(0) && withdrawRaw === BigInt(0)) return;

    setIsSubmitting(true);
    try {
      const kit = getSmartAccountKit();
      const holderScVal = new Address(contractId).toScVal();
      const collateralToken = asset === "eth" ? TESTNET.contracts.mockTokens.eth : TESTNET.contracts.mockTokens.btc;

      function buildRequestScVal(tokenAddress: string, amountRaw: bigint, requestType: number) {
        return xdr.ScVal.scvMap([
          new xdr.ScMapEntry({
            key: xdr.ScVal.scvSymbol("address"),
            val: new Address(tokenAddress).toScVal(),
          }),
          new xdr.ScMapEntry({
            key: xdr.ScVal.scvSymbol("amount"),
            val: nativeToScVal(amountRaw, { type: "i128" }),
          }),
          new xdr.ScMapEntry({
            key: xdr.ScVal.scvSymbol("request_type"),
            val: xdr.ScVal.scvU32(requestType),
          }),
        ]);
      }

      const requests: xdr.ScVal[] = [];
      if (repayRaw > BigInt(0)) {
        requests.push(buildRequestScVal(TESTNET.contracts.mockTokens.usdc, repayRaw, REQUEST_TYPE_REPAY));
      }
      if (withdrawRaw > BigInt(0)) {
        requests.push(buildRequestScVal(collateralToken, withdrawRaw, REQUEST_TYPE_WITHDRAW_COLLATERAL));
      }

      const txResult = await kit.executeAndSubmit(TESTNET.contracts.privateBlend.pool, "submit", [
        holderScVal,
        holderScVal,
        holderScVal,
        xdr.ScVal.scvVec(requests),
      ]);

      const label = [
        repayRaw > BigInt(0) ? `Repaid ${repayAmount} USDC` : null,
        withdrawRaw > BigInt(0) ? `withdrew ${withdrawAmount} ${asset.toUpperCase()}` : null,
      ]
        .filter(Boolean)
        .join(", ");

      if (txResult.success) {
        showResult({
          success: true,
          title: "Repay/withdraw confirmed on-chain",
          description: label,
          hash: txResult.hash,
        });
        recordActivity(contractId, { label, hash: txResult.hash, success: true });
        setRepayAmount("");
        setWithdrawAmount("");
      } else {
        const message = txResult.error?.message ?? "Transaction failed";
        showResult({ success: false, title: "Repay/withdraw failed", description: message });
        recordActivity(contractId, { label: "Repay/withdraw attempt", success: false, detail: message });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed unexpectedly";
      showResult({ success: false, title: "Repay/withdraw failed", description: message });
      recordActivity(contractId, { label: "Repay/withdraw attempt", success: false, detail: message });
    } finally {
      setIsSubmitting(false);
    }
  }

  const repayRawValue = toRawAmount(repayAmount);
  const withdrawRawValue = toRawAmount(withdrawAmount);
  const hasAmount = repayRawValue > BigInt(0) || withdrawRawValue > BigInt(0);
  const repayExceedsDebt = debt !== undefined && repayRawValue > BigInt(debt);
  const withdrawExceedsCollateral = collateral !== undefined && withdrawRawValue > BigInt(collateral);
  const canSubmit = hasAmount && !repayExceedsDebt && !withdrawExceedsCollateral;

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4 border border-border p-5">
      <span className="font-display text-lg uppercase tracking-wide">Repay &amp; withdraw</span>
      <p className="font-body text-sm text-muted-foreground">
        Pay down debt, pull collateral back out — bundled into one transaction.
        Neither needs the guard: you&apos;re reducing risk, not creating new
        borrow exposure.
      </p>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="repay-amount">
            Repay (USDC) — current debt:{" "}
            {loadingPosition ? <Skeleton className="inline-block h-3 w-12 align-middle" /> : formatAmount(debt)}
          </Label>
          {!loadingPosition && debt && debt !== "0" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => setRepayAmount(rawToInputValue(debt))}
            >
              Max
            </Button>
          )}
        </div>
        <Input
          id="repay-amount"
          type="number"
          min="0"
          step="0.01"
          value={repayAmount}
          onChange={(e) => setRepayAmount(e.target.value)}
          className="font-data"
          placeholder="0"
        />
        {repayExceedsDebt && (
          <span className="font-body text-xs text-guard-fail">
            More than the current debt ({formatAmount(debt)} USDC).
          </span>
        )}
      </div>

      <div className="flex gap-2">
        {(["eth", "btc"] as const).map((a) => (
          <Button
            key={a}
            variant={asset === a ? "default" : "outline"}
            size="sm"
            className="uppercase tracking-wide"
            onClick={() => setAsset(a)}
          >
            {a}
          </Button>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="withdraw-amount">
            Withdraw ({asset.toUpperCase()}) — current collateral:{" "}
            {loadingPosition ? <Skeleton className="inline-block h-3 w-12 align-middle" /> : formatAmount(collateral)}
          </Label>
          {!loadingPosition && collateral && collateral !== "0" && (
            <Button
              variant="ghost"
              size="sm"
              className="h-6 px-2 text-xs"
              onClick={() => setWithdrawAmount(rawToInputValue(collateral))}
            >
              Max
            </Button>
          )}
        </div>
        <Input
          id="withdraw-amount"
          type="number"
          min="0"
          step="0.01"
          value={withdrawAmount}
          onChange={(e) => setWithdrawAmount(e.target.value)}
          className="font-data"
          placeholder="0"
        />
        {withdrawExceedsCollateral && (
          <span className="font-body text-xs text-guard-fail">
            More than the current collateral ({formatAmount(collateral)} {asset.toUpperCase()}).
          </span>
        )}
      </div>

      <p className="font-body text-xs text-muted-foreground">
        Withdrawing without repaying enough debt may still fail — the pool
        itself checks that what&apos;s left stays safely collateralized before
        it allows it, the same protection as borrowing, just in reverse.
        &quot;Max&quot; on both at once (full repay, full withdraw) always
        works, since no debt is left to secure.
      </p>

      <Button
        size="lg"
        disabled={!contractId || !canSubmit || isSubmitting}
        onClick={handleSubmit}
        className="mt-2 h-12"
      >
        {!contractId
          ? "Connect a wallet first"
          : isSubmitting
            ? "Submitting…"
            : repayExceedsDebt || withdrawExceedsCollateral
              ? "Amount exceeds available balance"
              : "Repay / withdraw"}
      </Button>
    </div>
  );
}
