"use client";

import { useState } from "react";
import { useWallet } from "@/components/WalletProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Passkey create/connect/disconnect UI — separated from the page so
 * the wallet concern stays independent of whatever else the page
 * composes alongside it (the borrow flow, later the transparency
 * page, etc). */
export function WalletConnectCard() {
  const { contractId, isConnecting, error, createWallet, connectWallet, disconnectWallet } =
    useWallet();
  const [userName, setUserName] = useState("");

  if (contractId) {
    return (
      <div className="flex w-full flex-col items-center gap-2 border border-border p-5 text-center">
        <span className="font-data text-xs uppercase tracking-wide text-muted-foreground">
          Connected wallet
        </span>
        <code className="break-all font-data text-sm">{contractId}</code>
        <Button variant="link" size="sm" onClick={disconnectWallet} className="mt-1">
          Disconnect
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      <Input
        value={userName}
        onChange={(e) => setUserName(e.target.value)}
        placeholder="A name for this passkey (e.g. your email)"
      />
      <Button
        size="lg"
        disabled={isConnecting || userName.trim().length === 0}
        onClick={() => createWallet("Beacon", userName.trim())}
        className="h-12"
      >
        {isConnecting ? "Creating…" : "Create passkey wallet"}
      </Button>
      <Button
        size="lg"
        variant="outline"
        disabled={isConnecting}
        onClick={() => connectWallet()}
        className="h-12"
      >
        Connect existing wallet
      </Button>
      {error && <p className="text-center font-body text-sm text-guard-fail">{error}</p>}
    </div>
  );
}
