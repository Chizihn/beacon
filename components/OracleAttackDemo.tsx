"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

type GuardReading = { source: string; price: string; decimals: number; timestamp: string };
type GuardStep = { passed: boolean; spreadBps: number; reason: string; readings: GuardReading[] };
type AttackResponse = { before: GuardStep; during: GuardStep; after: GuardStep };

const SOURCE_LABELS: Record<string, string> = { reflectr: "Reflector", redstone: "RedStone" };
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

function Stamp({ label, step }: { label: string; step: GuardStep }) {
  return (
    <div className="flex flex-1 flex-col gap-2 border border-border p-4">
      <span className="font-body text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span
        className={`border-2 px-3 py-1 font-display text-xl uppercase leading-none tracking-wide ${
          step.passed ? "border-guard-pass text-guard-pass" : "border-guard-fail text-guard-fail"
        }`}
      >
        {step.passed ? "Guard passed" : "Guard refused"}
      </span>
      <Badge variant={step.passed ? "secondary" : "destructive"} className="w-fit font-data">
        {REASON_LABELS[step.reason] ?? step.reason} · {step.spreadBps} bps
      </Badge>
      <div className="flex flex-col gap-0.5">
        {step.readings.map((r) => (
          <span key={r.source} className="font-data text-xs text-muted-foreground">
            {SOURCE_LABELS[r.source] ?? r.source}: {formatPrice(r)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The guard's entire reason to exist, proven live in one click rather
 * than read about in a paragraph. This doesn't fabricate a bad price —
 * that would make the demo itself the thing you'd have to trust. It
 * tightens the guard's real threshold low enough that today's genuine
 * Reflector/RedStone spread trips it, using the exact same live
 * on-chain readings the app always reads, then restores the real
 * threshold immediately after (server-side, in a `finally` — see
 * app/api/demo/oracle-attack/route.ts). Needs no wallet: `check()` is
 * a pure read.
 */
export function OracleAttackDemo() {
  const [result, setResult] = useState<AttackResponse | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  async function run() {
    setIsRunning(true);
    setError(null);
    setResult(null);
    setRevealed(0);
    try {
      const res = await fetch("/api/demo/oracle-attack", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Simulation failed");
      setResult(json);
      setRevealed(1);
      setTimeout(() => setRevealed(2), 900);
      setTimeout(() => setRevealed(3), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed unexpectedly");
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-4 border border-border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="font-display text-lg uppercase tracking-wide">
            Simulate an oracle attack
          </span>
          <p className="font-body text-sm text-muted-foreground">
            Watch the guard refuse a borrow live, against real oracle data — no wallet needed.
          </p>
        </div>
        <Button onClick={run} disabled={isRunning}>
          {isRunning ? "Running…" : "Run simulation"}
        </Button>
      </div>

      {error && <p className="font-body text-sm text-guard-fail">{error}</p>}

      {isRunning && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Skeleton className="h-32 flex-1" />
          <Skeleton className="h-32 flex-1" />
          <Skeleton className="h-32 flex-1" />
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-2 sm:flex-row">
          {revealed >= 1 && <Stamp label="Before" step={result.before} />}
          {revealed >= 2 && <Stamp label="Threshold tightened" step={result.during} />}
          {revealed >= 3 && <Stamp label="Restored" step={result.after} />}
        </div>
      )}

      {result && revealed >= 3 && (
        <p className="font-body text-xs text-muted-foreground">
          The same real Reflector and RedStone readings the whole app always uses —
          the guard&apos;s threshold was tightened, then restored, not the data itself.
        </p>
      )}
    </div>
  );
}
