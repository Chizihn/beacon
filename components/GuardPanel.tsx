"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

type GuardReading = {
  source: string;
  price: string;
  decimals: number;
  timestamp: string;
};

export type GuardResponse = {
  passed: boolean;
  spreadBps: number;
  reason: string;
  readings: GuardReading[];
};

const SOURCE_LABELS: Record<string, string> = {
  reflectr: "Reflector",
  redstone: "RedStone",
};

const REASON_LABELS: Record<string, string> = {
  ok: "Within tolerance",
  spread: "Sources disagree too much",
  stale: "A source hasn't updated recently enough",
  missing: "A source returned no reading",
};

function formatPrice(reading: GuardReading): string {
  const value = Number(BigInt(reading.price)) / 10 ** reading.decimals;
  return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAge(timestamp: string): string {
  const ageSeconds = Math.floor(Date.now() / 1000) - Number(timestamp);
  if (ageSeconds < 60) return `${ageSeconds}s ago`;
  if (ageSeconds < 3600) return `${Math.floor(ageSeconds / 60)}m ago`;
  return `${Math.floor(ageSeconds / 3600)}h ago`;
}

/**
 * The stamp + manifest pattern (see docs/ARCHITECTURE.md / globals.css's
 * comment): a verdict stamp on the left, a ledger of exactly what was
 * checked on the right — not a pass/fail flag with nothing behind it.
 * This is the one piece of UI the entire project's pitch rests on:
 * showing the actual numbers, before any borrow button is enabled.
 */
export function GuardPanel({
  asset,
  onResult,
}: {
  asset: "eth" | "btc";
  /** Called with the fetched verdict (or null on failure) every time it
   * loads — lets a parent (e.g. the borrow button) react without a
   * second, duplicate fetch of the same endpoint. */
  onResult?: (data: GuardResponse | null) => void;
}) {
  const [data, setData] = useState<GuardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/guard/${asset}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.error) {
          setError(json.error);
          onResult?.(null);
        } else {
          setData(json);
          onResult?.(json);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Guard check failed");
          onResult?.(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onResult is expected to be a fresh closure each render, re-running on identity would defeat the point
  }, [asset]);

  return (
    <div className="flex flex-col border border-border sm:flex-row">
      {/* Stamp */}
      <div className="flex w-full flex-col items-start justify-center gap-2 p-5 sm:w-[220px] sm:shrink-0">
        <Badge variant="outline" className="font-data uppercase tracking-wide">
          {asset.toUpperCase()} collateral
        </Badge>

        {loading ? (
          <Skeleton className="h-9 w-40" />
        ) : error || !data ? (
          <span className="font-display text-2xl uppercase tracking-wide text-guard-fail">
            Unavailable
          </span>
        ) : (
          <span
            className={`border-2 px-3 py-1 font-display text-2xl uppercase leading-none tracking-wide ${
              data.passed
                ? "border-guard-pass text-guard-pass"
                : "border-guard-fail text-guard-fail"
            }`}
          >
            {data.passed ? "Guard Passed" : "Guard Refused"}
          </span>
        )}

        {data && (
          <Badge variant={data.passed ? "secondary" : "destructive"} className="font-data">
            {REASON_LABELS[data.reason] ?? data.reason} · {data.spreadBps} bps
          </Badge>
        )}
      </div>

      <Separator orientation="vertical" className="hidden border-dashed sm:block" />
      <Separator className="border-dashed sm:hidden" />

      {/* Manifest */}
      <div className="flex-1 p-2">
        {error && <p className="p-3 font-body text-sm text-guard-fail">{error}</p>}
        {data && (
          <Table>
            <TableBody>
              {data.readings.map((reading) => (
                <TableRow key={reading.source}>
                  <TableCell className="font-body">
                    {SOURCE_LABELS[reading.source] ?? reading.source}
                  </TableCell>
                  <TableCell className="text-right font-data tabular-nums">
                    {formatPrice(reading)}
                  </TableCell>
                  <TableCell className="text-right font-data text-xs text-muted-foreground tabular-nums">
                    {formatAge(reading.timestamp)}
                  </TableCell>
                </TableRow>
              ))}
              {data.readings.length === 0 && (
                <TableRow>
                  <TableCell className="font-body text-muted-foreground">
                    No oracle readings returned.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
