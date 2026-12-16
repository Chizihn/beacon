"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type FaucetResponse =
  | { success: true; ethTx: string; btcTx: string }
  | { success: false; error: string };

function storageKey(address: string): string {
  return `beacon:faucet:${address}`;
}

/**
 * A dedicated page for test collateral, not a button buried in the
 * dashboard — the standard shape for a testnet faucet (Circle's own
 * USDC faucet, Stellar's Friendbot). Gated the same way as `/app` and
 * `/history`: only the connected wallet's own address can request,
 * not an arbitrary pasted-in one — closes off the obvious abuse path
 * of spamming freshly-typed addresses without ever going through a
 * real passkey ceremony.
 *
 * The real, enforced guard against reuse is server-side and on-chain
 * (see `lib/stellar/faucet.ts` — wallet balance *and* pool position
 * both checked, not just balance alone). This page's own localStorage
 * flag is a UX nicety on top of that, not the real defense: it stops
 * accidental double-clicks and makes "already requested" obvious
 * without a network round-trip, but it's trivial to clear and isn't
 * relied on for anything the server doesn't also check.
 */
export default function FaucetPage() {
  const { contractId, isRestoring } = useWallet();
  const router = useRouter();
  const [alreadyRequested, setAlreadyRequested] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [result, setResult] = useState<FaucetResponse | null>(null);

  useEffect(() => {
    if (!isRestoring && !contractId) router.replace("/");
  }, [isRestoring, contractId, router]);

  useEffect(() => {
    if (!contractId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- same sync-with-an-external-system case as ThemeToggle.tsx: localStorage isn't available during the server render of this client component.
    setAlreadyRequested(Boolean(window.localStorage.getItem(storageKey(contractId))));
  }, [contractId]);

  if (isRestoring || !contractId) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-10">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  async function requestFunds() {
    if (!contractId) return;
    setRequesting(true);
    setResult(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: contractId }),
      });
      const json: FaucetResponse = await res.json();
      setResult(json);
      if (json.success) {
        window.localStorage.setItem(storageKey(contractId), String(Date.now()));
        setAlreadyRequested(true);
      }
    } catch (err) {
      setResult({ success: false, error: err instanceof Error ? err.message : "Request failed" });
    } finally {
      setRequesting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-10">
      <div className="flex flex-col gap-1">
        <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
          Testnet only
        </span>
        <h1 className="font-display text-3xl uppercase tracking-wide">Get test collateral</h1>
        <p className="max-w-md font-body text-sm text-muted-foreground">
          Mints 0.5 mock ETH and 0.5 mock BTC — no real value — directly to your
          connected wallet, so you can try a real borrow. One request per address,
          enforced on-chain, not just here.
        </p>
      </div>

      <div className="flex flex-col gap-3 border border-border p-5">
        <div className="flex items-center justify-between">
          <span className="font-display text-lg uppercase tracking-wide">Your wallet</span>
          <Badge variant="outline" className="font-data">
            Smart account
          </Badge>
        </div>
        <code className="break-all font-data text-xs text-muted-foreground">{contractId}</code>

        {alreadyRequested && !result && (
          <p className="font-body text-sm text-muted-foreground">
            Already requested from this browser for this wallet. If you&apos;ve since
            spent the collateral, the on-chain check below still applies — try again
            and it&apos;ll tell you either way.
          </p>
        )}

        <Button
          size="sm"
          variant="outline"
          className="self-start"
          disabled={requesting}
          onClick={requestFunds}
        >
          {requesting ? "Requesting…" : "Get test collateral"}
        </Button>

        {result && !result.success && (
          <p className="font-body text-sm text-guard-fail">{result.error}</p>
        )}

        {result && result.success && (
          <div className="flex flex-col gap-1 font-body text-sm text-guard-pass">
            <p>Funded — 0.5 ETH and 0.5 BTC minted to your wallet.</p>
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${result.ethTx}`}
              target="_blank"
              rel="noreferrer"
              className="font-data text-xs text-accent underline-offset-4 hover:underline"
            >
              ETH mint tx
            </a>
            <a
              href={`https://stellar.expert/explorer/testnet/tx/${result.btcTx}`}
              target="_blank"
              rel="noreferrer"
              className="font-data text-xs text-accent underline-offset-4 hover:underline"
            >
              BTC mint tx
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
