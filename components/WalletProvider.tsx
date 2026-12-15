"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { getSmartAccountKit } from "@/lib/smartAccountKit";

type WalletState = {
  contractId: string | null;
  /** True only during the initial silent-restore check on mount. Every
   * consumer should treat this as "don't know yet" — NOT as
   * disconnected — or the UI flashes a false "no wallet" state before
   * flipping to "connected" a moment later. */
  isRestoring: boolean;
  isConnecting: boolean;
  error: string | null;
  createWallet: (appName: string, userName: string) => Promise<boolean>;
  connectWallet: () => Promise<boolean>;
  disconnectWallet: () => Promise<void>;
};

const WalletContext = createContext<WalletState | null>(null);

/** WebAuthn ceremonies fail with raw DOMExceptions whose `.message` is
 * written for a spec reader, not an end user (e.g. "The operation
 * either timed out or was not allowed..." with a W3C spec link). Map
 * the ones users will actually hit to plain language; anything else
 * falls back to the real message rather than hiding it. */
function formatWalletError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError") {
      return "Passkey request was cancelled or timed out — try again.";
    }
    if (err.name === "InvalidStateError") {
      return "A passkey for this wallet already exists on this device.";
    }
    if (err.name === "SecurityError") {
      return "Passkeys need a secure (https) connection.";
    }
  }
  return err instanceof Error ? err.message : "Something went wrong — try again.";
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [contractId, setContractId] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(true);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // On load, try a silent restore from the kit's local storage — no
  // passkey prompt unless the user explicitly asks to connect/create.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const kit = getSmartAccountKit();
        const restored = await kit.connectWallet();
        if (!cancelled && restored?.contractId) {
          setContractId(restored.contractId);
        }
      } catch (err) {
        // Expected when there's no stored wallet yet — but log it, since a
        // real misconfiguration error would otherwise be silently hidden.
        console.warn("Silent wallet restore failed (expected if no wallet yet):", err);
      } finally {
        if (!cancelled) setIsRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const createWallet = useCallback(async (appName: string, userName: string) => {
    setIsConnecting(true);
    setError(null);
    try {
      const kit = getSmartAccountKit();
      const result = await kit.createWallet(appName, userName, {
        autoSubmit: true,
      });
      setContractId(result.contractId);
      return true;
    } catch (err) {
      console.error("createWallet failed:", err);
      setError(formatWalletError(err));
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const connectWallet = useCallback(async () => {
    setIsConnecting(true);
    setError(null);
    try {
      const kit = getSmartAccountKit();
      const result = await kit.connectWallet({ prompt: true });
      if (result?.contractId) {
        setContractId(result.contractId);
        return true;
      }
      return false;
    } catch (err) {
      console.error("connectWallet failed:", err);
      setError(formatWalletError(err));
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const disconnectWallet = useCallback(async () => {
    // A previous version only cleared React state, leaving the SDK's
    // stored credential intact — the next page load's silent-restore
    // effect would then race with a fresh "create wallet" click
    // (both triggering WebAuthn ceremonies at once), surfacing a
    // confusing NotAllowedError. kit.disconnect() actually forgets
    // the stored credential, so "disconnect" means what it says.
    try {
      const kit = getSmartAccountKit();
      await kit.disconnect();
    } catch (err) {
      console.warn("kit.disconnect() failed:", err);
    }
    setContractId(null);
  }, []);

  const value = useMemo(
    () => ({
      contractId,
      isRestoring,
      isConnecting,
      error,
      createWallet,
      connectWallet,
      disconnectWallet,
    }),
    [contractId, isRestoring, isConnecting, error, createWallet, connectWallet, disconnectWallet]
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used within a WalletProvider");
  return ctx;
}
