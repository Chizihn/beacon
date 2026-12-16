"use client";

/**
 * A lightweight "did it work, where's the proof" log — not a real
 * transaction-history page. This project's architecture deliberately
 * has no application database (the chain is the source of truth), so
 * a proper history view would need a backend or an indexer to be
 * worth building correctly. This is the cheap, honest alternative:
 * every tx hash this browser already sees (via the success toasts)
 * gets kept per-wallet in localStorage, each linking out to
 * stellar.expert for the real, verifiable record.
 */

export type ActivityEntry = {
  id: string;
  label: string;
  hash?: string;
  success: boolean;
  detail?: string;
  timestamp: number;
  /** Captured live, at the moment of a borrow — the only honest way
   * to answer "what did the guard show at the time" without a
   * contract redeploy to add an event (the guard's own check() is a
   * pure read, never persisted on-chain) or an app database (this
   * project deliberately has none — see this file's own top comment).
   * Not present for non-borrow entries (grants, revokes). */
  borrow?: {
    asset: "eth" | "btc";
    collateralAmount: string;
    borrowAmount: string;
    guard: { passed: boolean; spreadBps: number; reason: string };
  };
};

const EVENT_NAME = "beacon:activity";
const MAX_ENTRIES = 100;

function storageKey(contractId: string) {
  return `beacon:activity:${contractId}`;
}

export function getActivity(contractId: string): ActivityEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(contractId));
    return raw ? (JSON.parse(raw) as ActivityEntry[]) : [];
  } catch {
    return [];
  }
}

/** Same-tab localStorage writes don't fire the `storage` event (only
 * other tabs see that), so a custom event is how RecentActivity
 * updates immediately after a borrow instead of needing a reload. */
export function recordActivity(
  contractId: string,
  entry: Omit<ActivityEntry, "id" | "timestamp">
) {
  if (typeof window === "undefined") return;
  const next: ActivityEntry = { ...entry, id: crypto.randomUUID(), timestamp: Date.now() };
  const updated = [next, ...getActivity(contractId)].slice(0, MAX_ENTRIES);
  window.localStorage.setItem(storageKey(contractId), JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function subscribeActivity(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT_NAME, callback);
  return () => window.removeEventListener(EVENT_NAME, callback);
}
