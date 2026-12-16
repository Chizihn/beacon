"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import { RepayPanel } from "@/components/RepayPanel";
import { PositionPanel } from "@/components/PositionPanel";
import { RecentActivity } from "@/components/RecentActivity";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Its own route rather than buried below BorrowPanel on `/app` — it
 * was there originally, but finding it meant scrolling past the
 * entire borrow flow first. Same gating and layout spirit as `/app`
 * and `/history`.
 */
export default function RepayPage() {
  const { contractId, isRestoring } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (!isRestoring && !contractId) router.replace("/");
  }, [isRestoring, contractId, router]);

  if (isRestoring || !contractId) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
            Your dashboard
          </span>
          <h1 className="font-display text-3xl uppercase tracking-wide">Repay</h1>
          <p className="max-w-lg font-body text-sm text-muted-foreground">
            Pay down debt, pull collateral back out — the other half of the
            loan lifecycle Borrow starts.
          </p>
        </div>
        <RecentActivity contractId={contractId} />
      </div>

      <PositionPanel contractId={contractId} />
      <RepayPanel />
    </div>
  );
}
