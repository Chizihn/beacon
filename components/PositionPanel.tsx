"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type PositionResponse = {
  balances: { eth: string; btc: string; usdc: string };
  position: {
    collateral: Record<string, string>;
    liabilities: Record<string, string>;
    supply: Record<string, string>;
  };
  tokens: { eth: string; btc: string; usdc: string };
};

const ROWS = ["eth", "btc", "usdc"] as const;
const LABELS: Record<(typeof ROWS)[number], string> = { eth: "ETH", btc: "BTC", usdc: "USDC" };

function formatAmount(raw: string | undefined): string {
  if (!raw) return "0";
  const value = Number(BigInt(raw)) / 1e7;
  return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

/**
 * The piece the borrow form was missing on its own: what collateral
 * you actually hold, and whether you already have an open position —
 * without this, "type an amount and click Borrow" has no grounding
 * in anything real on screen.
 */
// Polled, not fetched once: an agent (or anyone else) can move this
// wallet's position without the browser knowing, so the numbers need
// to catch up on their own rather than waiting for a manual refresh —
// see scripts/agent-autopilot.mjs, which this is meant to be watched
// alongside.
const POLL_INTERVAL_MS = 5000;

export function PositionPanel({ contractId }: { contractId: string }) {
  const [data, setData] = useState<PositionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [funding, setFunding] = useState(false);
  const [faucetError, setFaucetError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    function load() {
      fetch(`/api/positions/${contractId}`)
        .then((res) => res.json())
        .then((json) => {
          if (cancelled) return;
          if (json.error) setError(json.error);
          else {
            setError(null);
            setData(json);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
        });
    }

    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [contractId]);

  const hasNoCollateral = data?.balances.eth === "0" && data?.balances.btc === "0";

  async function requestTestCollateral() {
    setFunding(true);
    setFaucetError(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: contractId }),
      });
      const json = await res.json();
      if (!json.success) setFaucetError(json.error ?? "Faucet request failed");
      // Balances catch up on the next 5s poll — no need to force one.
    } catch (err) {
      setFaucetError(err instanceof Error ? err.message : "Faucet request failed");
    } finally {
      setFunding(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 border border-border p-5">
      <div className="flex items-center justify-between">
        <span className="font-display text-lg uppercase tracking-wide">Your position</span>
        <Badge variant="outline" className="font-data">
          Live · pool reads
        </Badge>
      </div>

      {error && <p className="font-body text-sm text-guard-fail">{error}</p>}

      {hasNoCollateral && (
        <div className="flex flex-col gap-2 border border-dashed border-border bg-muted/30 p-3">
          <p className="font-body text-sm text-muted-foreground">
            This wallet has no test collateral yet. Get some mock ETH and BTC — testnet
            only, no real value — to try a real borrow.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="self-start"
            disabled={funding}
            onClick={requestTestCollateral}
          >
            {funding ? "Requesting…" : "Get test collateral"}
          </Button>
          {faucetError && <p className="font-body text-xs text-guard-fail">{faucetError}</p>}
        </div>
      )}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Asset</TableHead>
            <TableHead className="text-right">Wallet</TableHead>
            <TableHead className="text-right">Collateral</TableHead>
            <TableHead className="text-right">Borrowed</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map((row) => (
            <TableRow key={row}>
              <TableCell className="font-body">{LABELS[row]}</TableCell>
              <TableCell className="text-right font-data tabular-nums">
                {!data && !error ? (
                  <Skeleton className="ml-auto h-4 w-14" />
                ) : (
                  formatAmount(data?.balances[row])
                )}
              </TableCell>
              <TableCell className="text-right font-data tabular-nums text-muted-foreground">
                {!data && !error ? (
                  <Skeleton className="ml-auto h-4 w-14" />
                ) : (
                  formatAmount(data?.position.collateral[data.tokens[row]])
                )}
              </TableCell>
              <TableCell className="text-right font-data tabular-nums text-muted-foreground">
                {!data && !error ? (
                  <Skeleton className="ml-auto h-4 w-14" />
                ) : (
                  formatAmount(data?.position.liabilities[data.tokens[row]])
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
