"use client";

import { useState } from "react";
import { useWallet } from "@/components/WalletProvider";

export default function Home() {
  const { contractId, isConnecting, error, createWallet, connectWallet, disconnectWallet } =
    useWallet();
  const [userName, setUserName] = useState("");

  return (
    <div className="flex flex-col flex-1 items-center justify-center bg-zinc-50 font-sans dark:bg-black">
      <main className="flex flex-1 w-full max-w-md flex-col items-center justify-center gap-6 py-32 px-8">
        <h1 className="text-3xl font-semibold tracking-tight text-black dark:text-zinc-50">
          Beacon
        </h1>
        <p className="max-w-sm text-center text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          No seed phrase. Create or connect a passkey-backed smart account on
          Stellar testnet.
        </p>

        {contractId ? (
          <div className="flex w-full flex-col items-center gap-3 rounded-xl border border-black/10 bg-white p-6 text-center dark:border-white/10 dark:bg-zinc-900">
            <span className="text-xs uppercase tracking-wide text-zinc-500">
              Connected wallet
            </span>
            <code className="break-all text-sm text-zinc-900 dark:text-zinc-100">
              {contractId}
            </code>
            <button
              onClick={disconnectWallet}
              className="mt-2 text-sm text-zinc-500 underline hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Disconnect
            </button>
          </div>
        ) : (
          <div className="flex w-full flex-col gap-3">
            <input
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="A name for this passkey (e.g. your email)"
              className="w-full rounded-full border border-black/10 bg-white px-5 py-3 text-sm outline-none focus:border-black/30 dark:border-white/10 dark:bg-zinc-900 dark:focus:border-white/30"
            />
            <button
              disabled={isConnecting || userName.trim().length === 0}
              onClick={() => createWallet("Beacon", userName.trim())}
              className="flex h-12 w-full items-center justify-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-[#383838] disabled:opacity-50 dark:hover:bg-[#ccc]"
            >
              {isConnecting ? "Creating…" : "Create passkey wallet"}
            </button>
            <button
              disabled={isConnecting}
              onClick={() => connectWallet()}
              className="flex h-12 w-full items-center justify-center rounded-full border border-black/10 px-5 text-sm font-medium transition-colors hover:bg-black/[.04] disabled:opacity-50 dark:border-white/10 dark:hover:bg-white/[.06]"
            >
              Connect existing wallet
            </button>
          </div>
        )}

        {error && (
          <p className="max-w-sm text-center text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </main>
    </div>
  );
}
