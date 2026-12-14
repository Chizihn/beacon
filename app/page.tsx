"use client";

import { useWallet } from "@/components/WalletProvider";
import { WalletConnectCard } from "@/components/WalletConnectCard";
import { BorrowPanel } from "@/components/BorrowPanel";
import { AgentDelegationPanel } from "@/components/AgentDelegationPanel";

export default function Home() {
  const { contractId } = useWallet();

  return (
    <div className="flex flex-1 flex-col items-center bg-background">
      <main className="flex w-full max-w-2xl flex-1 flex-col items-center gap-8 px-6 py-16">
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="font-display text-4xl uppercase tracking-wide">Beacon</h1>
          <p className="max-w-sm font-body text-sm leading-6 text-muted-foreground">
            No seed phrase. Borrow against tokenized collateral only after an
            on-chain price guard checks two independent oracles — live, before
            you can even click borrow.
          </p>
        </div>

        <WalletConnectCard />

        {contractId && (
          <>
            <BorrowPanel />
            <AgentDelegationPanel />
          </>
        )}
      </main>
    </div>
  );
}
