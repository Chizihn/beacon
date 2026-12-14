"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useWallet } from "@/components/WalletProvider";
import { GuardPanel, type GuardResponse } from "@/components/GuardPanel";
import { getSmartAccountKit } from "@/lib/smartAccountKit";
import { TESTNET } from "@/lib/config";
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
  const [asset, setAsset] = useState<SupportedAsset>("eth");
  const [guardPassed, setGuardPassed] = useState(false);
  const [collateralAmount, setCollateralAmount] = useState("1");
  const [borrowAmount, setBorrowAmount] = useState("100");
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleGuardResult(data: GuardResponse | null) {
    setGuardPassed(Boolean(data?.passed));
  }

  async function handleBorrow() {
    if (!contractId) return;
    setIsSubmitting(true);
    try {
      const kit = getSmartAccountKit();
      const txResult = await kit.executeAndSubmit(
        TESTNET.contracts.guardedBorrow,
        "guarded_borrow",
        [
          contractId,
          { tag: asset === "eth" ? "Eth" : "Btc", values: undefined },
          toRawAmount(collateralAmount),
          toRawAmount(borrowAmount),
        ]
      );
      if (txResult.success) {
        toast.success("Borrow confirmed on-chain", { description: txResult.hash });
      } else {
        toast.error("Borrow failed", {
          description: txResult.error?.message ?? "Transaction failed",
        });
      }
    } catch (err) {
      toast.error("Borrow failed", {
        description: err instanceof Error ? err.message : "Borrow failed unexpectedly",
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
              setGuardPassed(false);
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
