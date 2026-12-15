"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getActivity, subscribeActivity, type ActivityEntry } from "@/lib/activityLog";

function formatAge(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

function RecentActivityList({ contractId }: { contractId: string }) {
  const [entries, setEntries] = useState<ActivityEntry[]>([]);

  useEffect(() => {
    const refresh = () => setEntries(getActivity(contractId));
    refresh();
    return subscribeActivity(refresh);
  }, [contractId]);

  if (entries.length === 0) {
    return (
      <p className="px-4 font-body text-sm text-muted-foreground">
        Nothing yet — actions you take will show up here, each one linking to
        its real transaction on stellar.expert.
      </p>
    );
  }

  return (
    <ul className="flex flex-col divide-y divide-border px-4">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-col gap-1.5 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-body text-sm">{entry.label}</span>
            <Badge variant={entry.success ? "secondary" : "destructive"} className="font-data">
              {entry.success ? "Confirmed" : "Failed"}
            </Badge>
          </div>
          {entry.detail && (
            <span className="font-data text-xs text-muted-foreground">{entry.detail}</span>
          )}
          <div className="flex items-center justify-between">
            <span className="font-data text-xs text-muted-foreground">
              {formatAge(entry.timestamp)}
            </span>
            {entry.hash && (
              <a
                href={`https://stellar.expert/explorer/testnet/tx/${entry.hash}`}
                target="_blank"
                rel="noreferrer"
                className="font-data text-xs text-accent underline-offset-4 hover:underline"
              >
                View on stellar.expert
              </a>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * A slide-out sheet rather than an always-visible card — the
 * dashboard's main column is for the thing you're actively doing
 * (checking your position, borrowing); activity history is
 * secondary, reached for rather than always taking up space.
 */
export function RecentActivity({ contractId }: { contractId: string }) {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="outline" size="sm">
            Recent activity
          </Button>
        }
      />
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle className="font-display uppercase tracking-wide">Recent activity</SheetTitle>
          <SheetDescription>Kept on this device only — each entry links to the real transaction.</SheetDescription>
        </SheetHeader>
        <RecentActivityList contractId={contractId} />
      </SheetContent>
    </Sheet>
  );
}
