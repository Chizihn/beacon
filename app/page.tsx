"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import { useConnectDialog } from "@/components/ConnectWalletDialog";
import { MarketCaseFile } from "@/components/MarketCaseFile";
import { HowItWorks } from "@/components/HowItWorks";
import { OracleAttackDemo } from "@/components/OracleAttackDemo";
import { Button } from "@/components/ui/button";

export default function Home() {
  const { contractId, isRestoring } = useWallet();
  const { open } = useConnectDialog();
  const router = useRouter();

  // A returning, already-connected visitor lands on the dashboard,
  // not the pitch they've already seen.
  useEffect(() => {
    if (!isRestoring && contractId) router.replace("/app");
  }, [isRestoring, contractId, router]);

  return (
    <div className="flex flex-1 flex-col bg-background">
      <MarketCaseFile />
      <HowItWorks />

      <section className="border-b border-border">
        <div className="mx-auto max-w-4xl px-6 py-14">
          <OracleAttackDemo />
        </div>
      </section>

      <section className="border-b border-border">
        <div className="mx-auto grid max-w-5xl gap-0 sm:grid-cols-2">
          <div className="flex flex-col items-start gap-3 p-10 sm:border-r sm:border-border">
            <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
              Try it — testnet
            </span>
            <h2 className="font-display text-2xl uppercase tracking-wide">Connect and borrow</h2>
            <p className="font-body text-sm leading-6 text-muted-foreground">
              A passkey wallet, sponsored fees, and the guard enforced on-chain
              before any borrow goes through.
            </p>
            <Button size="lg" className="mt-2 h-12" onClick={open}>
              Connect a wallet
            </Button>
          </div>
          <div className="flex flex-col items-start gap-3 bg-surface p-10">
            <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
              No wallet needed
            </span>
            <h2 className="font-display text-2xl uppercase tracking-wide">
              See the live RWA prices
            </h2>
            <p className="font-body text-sm leading-6 text-muted-foreground">
              Real mainnet price data for two of Centrifuge&apos;s actual
              tokenized funds — verifiable by anyone.
            </p>
            <Button
              size="lg"
              variant="outline"
              className="mt-2 h-12"
              render={<a href="/transparency">View transparency page</a>}
            />

          </div>
        </div>
      </section>
    </div>
  );
}
