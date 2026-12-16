"use client";

import { useState } from "react";
import { Address, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { useWallet } from "@/components/WalletProvider";
import { GuardPanel, type GuardResponse } from "@/components/GuardPanel";
import { getSmartAccountKit } from "@/lib/smartAccountKit";
import { TESTNET } from "@/lib/config";
import { recordActivity } from "@/lib/activityLog";
import { useTransactionResult } from "@/components/TransactionResultDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SupportedAsset = "eth" | "btc";

/** Decimal amount -> raw i128 units (all our mock tokens use 7 decimals). */
function toRawAmount(decimalAmount: string): bigint {
  const value = Number(decimalAmount);
  if (!Number.isFinite(value) || value < 0) return BigInt(0);
  return BigInt(Math.round(value * 1e7));
}

/**
 * The guard panel renders before the borrow button is even enabled —
 * see docs/ARCHITECTURE.md's data-flow section: this ordering is
 * load-bearing for the product's actual pitch, not just nice UX.
 */
export function BorrowPanel() {
  const { contractId } = useWallet();
  const { showResult } = useTransactionResult();
  const [asset, setAsset] = useState<SupportedAsset>("eth");
  const [guardResult, setGuardResult] = useState<GuardResponse | null>(null);
  const [collateralAmount, setCollateralAmount] = useState("1");
  const [borrowAmount, setBorrowAmount] = useState("100");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const guardPassed = Boolean(guardResult?.passed);

  function handleGuardResult(data: GuardResponse | null) {
    setGuardResult(data);
  }

  async function handleBorrow() {
    if (!contractId) return;
    setIsSubmitting(true);
    const borrowSnapshot = guardResult
      ? {
          asset,
          collateralAmount,
          borrowAmount,
          guard: {
            passed: guardResult.passed,
            spreadBps: guardResult.spreadBps,
            reason: guardResult.reason,
          },
        }
      : undefined;
    try {
      const kit = getSmartAccountKit();
      // `kit.execute()` forwards these as opaque `Val`s (the smart
      // account's own `execute` has no per-argument type spec for its
      // target's function) — the generic, spec-less `nativeToScVal`
      // has no concept of our `{tag, values}` union convention or of
      // a bare string meaning `Address`, so a plain string/object here
      // silently gets the wrong ScVal shape (a Map instead of the
      // contract's real enum Vec-of-Symbol encoding, a String instead
      // of an Address) and the contract traps on decode with
      // `Error(WasmVm, InvalidAction)`. Confirmed from the SDK's own
      // `nativeToScVal` source, not assumed — pre-building each ScVal
      // explicitly (matching `guarded_borrow`'s real signature, same
      // as `scripts/agent-borrow.mjs`'s already-proven call) sidesteps
      // the generic conversion entirely, since an already-built
      // `xdr.ScVal` is passed through unchanged.
      const txResult = await kit.executeAndSubmit(
        TESTNET.contracts.guardedBorrow,
        "guarded_borrow",
        [
          new Address(contractId).toScVal(),
          xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(asset === "eth" ? "Eth" : "Btc")]),
          nativeToScVal(toRawAmount(collateralAmount), { type: "i128" }),
          nativeToScVal(toRawAmount(borrowAmount), { type: "i128" }),
        ]
      );

      if (txResult.success) {
        showResult({
          success: true,
          title: "Borrow confirmed on-chain",
          description: `Borrowed ${borrowAmount} USDC against ${collateralAmount} ${asset.toUpperCase()}.`,
          hash: txResult.hash,
        });
        recordActivity(contractId, {
          label: `Borrowed ${borrowAmount} USDC against ${collateralAmount} ${asset.toUpperCase()}`,
          hash: txResult.hash,
          success: true,
          borrow: borrowSnapshot,
        });
      } else {
        const message = txResult.error?.message ?? "Transaction failed";
        showResult({ success: false, title: "Borrow failed", description: message });
        recordActivity(contractId, {
          label: `Borrow attempt (${asset.toUpperCase()})`,
          success: false,
          detail: message,
          borrow: borrowSnapshot,
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Borrow failed unexpectedly";
      showResult({ success: false, title: "Borrow failed", description: message });
      recordActivity(contractId, {
        label: `Borrow attempt (${asset.toUpperCase()})`,
        success: false,
        detail: message,
        borrow: borrowSnapshot,
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex w-full max-w-2xl flex-col gap-4">
      <div className="flex gap-2">
        {(["eth", "btc"] as const).map((a) => (
          <Button
            key={a}
            variant={asset === a ? "default" : "outline"}
            className="uppercase tracking-wide"
            onClick={() => {
              setAsset(a);
              setGuardResult(null);
            }}
          >
            {a}
          </Button>
        ))}
      </div>

      <GuardPanel key={asset} asset={asset} onResult={handleGuardResult} />

      <div className="flex flex-col gap-3 border border-border p-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="collateral-amount">Collateral ({asset.toUpperCase()})</Label>
          <Input
            id="collateral-amount"
            type="number"
            min="0"
            step="0.01"
            value={collateralAmount}
            onChange={(e) => setCollateralAmount(e.target.value)}
            className="font-data"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="borrow-amount">Borrow (mock USDC)</Label>
          <Input
            id="borrow-amount"
            type="number"
            min="0"
            step="0.01"
            value={borrowAmount}
            onChange={(e) => setBorrowAmount(e.target.value)}
            className="font-data"
          />
        </div>

        <Button
          size="lg"
          disabled={!contractId || !guardPassed || isSubmitting}
          onClick={handleBorrow}
          className="mt-2 h-12"
        >
          {!contractId
            ? "Connect a wallet first"
            : isSubmitting
              ? "Submitting…"
              : !guardPassed
                ? "Guard must pass before borrowing"
                : "Borrow"}
        </Button>
      </div>
    </div>
  );
}
