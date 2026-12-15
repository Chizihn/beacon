"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import { BorrowPanel } from "@/components/BorrowPanel";
import { AgentDelegationPanel } from "@/components/AgentDelegationPanel";
import { PositionPanel } from "@/components/PositionPanel";
import { RecentActivity } from "@/components/RecentActivity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The actual working dashboard — deliberately a separate route from
 * the marketing home page, not the same page with the app bolted on
 * underneath. Connecting a wallet (ConnectWalletDialog) routes here;
 * landing here without a connected wallet routes back.
 */
export default function AppPage() {
  const { contractId, isRestoring, disconnectWallet } = useWallet();
  const router = useRouter();

  useEffect(() => {
    if (!isRestoring && !contractId) router.replace("/");
  }, [isRestoring, contractId, router]);

  if (isRestoring || !contractId) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
        <Skeleton className="h-8 w-48" />
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-80 lg:col-span-7" />
          <Skeleton className="h-80 lg:col-span-5" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
            Your dashboard
          </span>
          <h1 className="font-display text-3xl uppercase tracking-wide">Borrow</h1>
          <p className="max-w-lg font-body text-sm text-muted-foreground">
            Every borrow below checks two independent price oracles live first —
            the contract itself refuses it on-chain if they disagree too much or
            either is stale.
          </p>
        </div>
        <RecentActivity contractId={contractId} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <PositionPanel contractId={contractId} />
          <BorrowPanel />
        </div>

        <div className="flex flex-col gap-6 lg:col-span-5">
          <div className="flex flex-col gap-2 border border-border p-5">
            <div className="flex items-center justify-between">
              <span className="font-display text-lg uppercase tracking-wide">Account</span>
              <Badge variant="outline" className="font-data">
                Smart account
              </Badge>
            </div>
            <code className="break-all font-data text-xs text-muted-foreground">
              {contractId}
            </code>
            <Button variant="destructive" size="sm" onClick={disconnectWallet} className="mt-1 self-start">
              Disconnect
            </Button>
          </div>

          <AgentDelegationPanel />
        </div>
      </div>
    </div>
  );
}
