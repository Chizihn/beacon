"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import { getActivity, subscribeActivity, type ActivityEntry } from "@/lib/activityLog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const REASON_LABELS: Record<string, string> = {
  ok: "Within tolerance",
  spread: "Sources disagree too much",
  stale: "A source hasn't updated recently enough",
  missing: "A source returned no reading",
};

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Past borrows, and what the guard showed at the time — the stretch
 * item from docs/SCOPE.md. Deliberately not a real backend/indexer:
 * this project has no application database (see lib/activityLog.ts's
 * own comment), and the guard's own check() is a pure read, never
 * persisted on-chain, so there is no event to read this back from
 * after the fact either way. This reads the same per-browser log
 * `RecentActivity` does, filtered to entries that actually carry a
 * borrow snapshot, captured live at the moment of the action — not
 * fabricated afterward — and says plainly, on the page itself, that
 * it's a local record pointing at the real one.
 */
export default function HistoryPage() {
  const { contractId, isRestoring } = useWallet();
  const router = useRouter();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);

  useEffect(() => {
    if (!isRestoring && !contractId) router.replace("/");
  }, [isRestoring, contractId, router]);

  useEffect(() => {
    if (!contractId) return;
    const refresh = () => setEntries(getActivity(contractId));
    refresh();
    return subscribeActivity(refresh);
  }, [contractId]);

  if (isRestoring || !contractId) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const borrows = entries.filter((e) => e.borrow);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
      <div className="flex flex-col gap-1">
        <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
          Borrow history
        </span>
        <h1 className="font-display text-3xl uppercase tracking-wide">
          Past borrows, and what the guard showed
        </h1>
        <p className="max-w-2xl font-body text-sm text-muted-foreground">
          Kept on this device only, captured live at the moment of each action —
          this project has no application database, and the guard&apos;s own check
          is a pure read, never recorded on-chain. The real record is each
          transaction itself; every row below links to it.
        </p>
      </div>

      {borrows.length === 0 ? (
        <p className="font-body text-sm text-muted-foreground">
          No borrows from this wallet, on this device, yet.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Asset</TableHead>
              <TableHead className="text-right">Collateral</TableHead>
              <TableHead className="text-right">Borrowed</TableHead>
              <TableHead>Guard, at the time</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {borrows.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="font-data text-xs text-muted-foreground">
                  {formatDate(entry.timestamp)}
                </TableCell>
                <TableCell className="font-body uppercase">{entry.borrow?.asset}</TableCell>
                <TableCell className="text-right font-data tabular-nums">
                  {entry.borrow?.collateralAmount}
                </TableCell>
                <TableCell className="text-right font-data tabular-nums">
                  {entry.borrow?.borrowAmount} USDC
                </TableCell>
                <TableCell>
                  {entry.borrow && (
                    <Badge
                      variant={entry.borrow.guard.passed ? "secondary" : "destructive"}
                      className="font-data"
                    >
                      {REASON_LABELS[entry.borrow.guard.reason] ?? entry.borrow.guard.reason} ·{" "}
                      {entry.borrow.guard.spreadBps} bps
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={entry.success ? "secondary" : "destructive"} className="font-data">
                    {entry.success ? "Confirmed" : "Failed"}
                  </Badge>
                </TableCell>
                <TableCell>
                  {entry.hash && (
                    <a
                      href={`https://stellar.expert/explorer/testnet/tx/${entry.hash}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-data text-xs text-accent underline-offset-4 hover:underline"
                    >
                      View
                    </a>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
