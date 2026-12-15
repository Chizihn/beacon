"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@/components/WalletProvider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ConnectDialogState = { open: () => void };

const ConnectDialogContext = createContext<ConnectDialogState | null>(null);

/**
 * Connecting is the one action that needs to be reachable from
 * everywhere (header, home hero, the "try it" band) without every
 * caller owning its own dialog instance. One dialog, mounted once
 * near the root, opened from anywhere via this hook.
 */
export function useConnectDialog() {
  const ctx = useContext(ConnectDialogContext);
  if (!ctx) throw new Error("useConnectDialog must be used within a ConnectWalletDialogProvider");
  return ctx;
}

export function ConnectWalletDialogProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const open = useCallback(() => setIsOpen(true), []);
  const value = useMemo(() => ({ open }), [open]);

  return (
    <ConnectDialogContext.Provider value={value}>
      {children}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl uppercase tracking-wide">
              Connect your wallet
            </DialogTitle>
            <DialogDescription>
              A passkey-backed smart account — no seed phrase, fees sponsored.
            </DialogDescription>
          </DialogHeader>
          <ConnectWalletForm onConnected={() => setIsOpen(false)} />
        </DialogContent>
      </Dialog>
    </ConnectDialogContext.Provider>
  );
}

function ConnectWalletForm({ onConnected }: { onConnected: () => void }) {
  const { isConnecting, error, createWallet, connectWallet } = useWallet();
  const [userName, setUserName] = useState("");
  const router = useRouter();

  async function handleCreate() {
    const ok = await createWallet("Beacon", userName.trim());
    if (ok) {
      onConnected();
      router.push("/app");
    }
  }

  async function handleConnect() {
    const ok = await connectWallet();
    if (ok) {
      onConnected();
      router.push("/app");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Input
        value={userName}
        onChange={(e) => setUserName(e.target.value)}
        placeholder="A name for this passkey (e.g. your email)"
      />
      <Button
        size="lg"
        disabled={isConnecting || userName.trim().length === 0}
        onClick={handleCreate}
        className="h-12"
      >
        {isConnecting ? "Creating…" : "Create passkey wallet"}
      </Button>
      <Button
        size="lg"
        variant="outline"
        disabled={isConnecting}
        onClick={handleConnect}
        className="h-12"
      >
        Connect existing wallet
      </Button>
      {error && <p className="text-center font-body text-sm text-guard-fail">{error}</p>}
    </div>
  );
}
