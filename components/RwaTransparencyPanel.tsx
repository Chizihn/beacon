"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

type RwaReading = {
  symbol: "deJAAA" | "deJTRSY";
  price: string;
  decimals: number;
  timestamp: string;
};

const LABELS: Record<RwaReading["symbol"], string> = {
  deJAAA: "Centrifuge deJAAA — Janus Henderson Anemoy AAA CLO Fund",
  deJTRSY: "Centrifuge deJTRSY — Janus Henderson Anemoy Treasury Fund",
};

function formatPrice(reading: RwaReading): string {
  const value = Number(BigInt(reading.price)) / 10 ** reading.decimals;
  return `$${value.toFixed(4)}`;
}

function formatAge(timestamp: string): string {
  const ageSeconds = Math.floor(Date.now() / 1000) - Number(timestamp);
  const hours = Math.floor(ageSeconds / 3600);
  if (hours < 1) return `${Math.floor(ageSeconds / 60)}m ago`;
  return `${hours}h ago`;
}

/**
 * No wallet, no guard verdict — this is a direct, live read of the
 * real mainnet feeds for Centrifuge's actual tokenized fund tokens.
 * Only one independent oracle source is confirmed for these two
 * tokens (see docs/RESEARCH.md), so this is a transparency reading,
 * not a pass/fail check — the project's core "$2M-vs-$3-5B" claim,
 * made verifiable rather than just cited.
 */
export function RwaTransparencyPanel() {
  const [readings, setReadings] = useState<RwaReading[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/rwa-prices")
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.error) setError(json.error);
        else setReadings(json.readings);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex w-full flex-col gap-3 border border-border p-5">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg uppercase tracking-wide">Real RWA prices</span>
        <Badge variant="secondary" className="font-data">
          Live · Stellar mainnet
        </Badge>
      </div>

      {error && <p className="font-body text-sm text-guard-fail">{error}</p>}

      {!error && !readings && (
        <Table>
          <TableBody>
            {(["deJAAA", "deJTRSY"] as const).map((symbol) => (
              <TableRow key={symbol}>
                <TableCell className="font-body text-muted-foreground">{LABELS[symbol]}</TableCell>
                <TableCell className="text-right">
                  <Skeleton className="ml-auto h-4 w-16" />
                </TableCell>
                <TableCell className="text-right">
                  <Skeleton className="ml-auto h-4 w-14" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {readings && (
        <Table>
          <TableBody>
            {readings.map((reading) => (
              <TableRow key={reading.symbol}>
                <TableCell className="font-body">{LABELS[reading.symbol]}</TableCell>
                <TableCell className="text-right font-data tabular-nums">
                  {formatPrice(reading)}
                </TableCell>
                <TableCell className="text-right font-data text-xs text-muted-foreground tabular-nums">
                  {formatAge(reading.timestamp)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <p className="font-data text-xs text-muted-foreground">
        Source: RedStone&apos;s real mainnet price feeds, read directly from Stellar —
        verify yourself with <code>stellar contract invoke</code> against the
        addresses in <code>lib/config.ts</code>.
      </p>
    </div>
  );
}
