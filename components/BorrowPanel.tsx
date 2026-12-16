"use client";

import { useEffect, useState } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";

type SupportedAsset = "eth" | "btc";

/** Decimal amount -> raw i128 units (all our mock tokens use 7 decimals). */
function toRawAmount(decimalAmount: string): bigint {
  const value = Number(decimalAmount);
  if (!Number.isFinite(value) || value < 0) return BigInt(0);
  return BigInt(Math.round(value * 1e7));
}

function formatAmount(raw: string | undefined): string {
  if (!raw) return "0";
  return (Number(BigInt(raw)) / 1e7).toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function rawToInputValue(raw: string | undefined): string {
  if (!raw || raw === "0") return "0";
  return (Number(BigInt(raw)) / 1e7).toString();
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
  // Defaults fit comfortably inside the 0.5 ETH / 0.5 BTC faucet grant
  // so a first-time visitor can try borrowing immediately without editing.
  const [collateralAmount, setCollateralAmount] = useState("0.25");
  const [borrowAmount, setBorrowAmount] = useState("50");
  const [balances, setBalances] = useState<Record<SupportedAsset, string> | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(Boolean(contractId));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const guardPassed = Boolean(guardResult?.passed);

  useEffect(() => {
    if (!contractId) return;
    let cancelled = false;
    fetch(`/api/positions/${contractId}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled || json.error || !json.balances) return;
        setBalances({
          eth: String(json.balances.eth ?? "0"),
          btc: String(json.balances.btc ?? "0"),
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingBalance(false);
      });
    return () => {
      cancelled = true;
    };
  }, [contractId]);

  function refreshBalances(accountId: string) {
    fetch(`/api/positions/${accountId}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.error || !json.balances) return;
        setBalances({
          eth: String(json.balances.eth ?? "0"),
          btc: String(json.balances.btc ?? "0"),
        });
      })
      .catch(() => undefined);
  }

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
        refreshBalances(contractId);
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

  const activeBalance = balances?.[asset];
  const collateralRaw = toRawAmount(collateralAmount);
  const borrowRaw = toRawAmount(borrowAmount);
  const exceedsBalance = activeBalance !== undefined && collateralRaw > BigInt(activeBalance);
  const hasValidAmounts = collateralRaw > BigInt(0) && borrowRaw > BigInt(0);
  const canBorrow = Boolean(contractId) && guardPassed && hasValidAmounts && !exceedsBalance;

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
          <div className="flex items-center justify-between">
            <Label htmlFor="collateral-amount">
              Collateral ({asset.toUpperCase()}) — wallet:{" "}
              {loadingBalance ? (
                <Skeleton className="inline-block h-3 w-12 align-middle" />
              ) : (
                formatAmount(activeBalance)
              )}
            </Label>
            {!loadingBalance && activeBalance && activeBalance !== "0" && (
              <Button
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-xs"
                onClick={() => setCollateralAmount(rawToInputValue(activeBalance))}
              >
                Max
              </Button>
            )}
          </div>
          <Input
            id="collateral-amount"
            type="number"
            min="0"
            step="0.01"
            value={collateralAmount}
            onChange={(e) => setCollateralAmount(e.target.value)}
            className="font-data"
          />
          {exceedsBalance && (
            <span className="font-body text-xs text-guard-fail">
              Exceeds your wallet balance ({formatAmount(activeBalance)} {asset.toUpperCase()}).
            </span>
          )}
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
          disabled={!canBorrow || isSubmitting}
          onClick={handleBorrow}
          className="mt-2 h-12"
        >
          {!contractId
            ? "Connect a wallet first"
            : isSubmitting
              ? "Submitting…"
              : !guardPassed
                ? "Guard must pass before borrowing"
                : exceedsBalance
                  ? "Exceeds wallet balance"
                  : !hasValidAmounts
                    ? "Enter collateral and borrow amounts"
                    : "Borrow"}
        </Button>
      </div>
    </div>
  );
}
