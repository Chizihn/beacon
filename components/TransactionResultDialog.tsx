"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2Icon, CopyIcon, ExternalLinkIcon, XCircleIcon } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

type TransactionResult = {
  success: boolean;
  title: string;
  description?: string;
  hash?: string;
};

type TransactionResultContextValue = {
  showResult: (result: TransactionResult) => void;
};

const TransactionResultContext = createContext<TransactionResultContextValue | null>(null);

/**
 * A real on-chain confirmation or failure deserves a modal a user has
 * to actively dismiss, not a toast that vanishes in a few seconds —
 * this is crypto; the tx hash is the only receipt there is, and it
 * needs to stay on screen long enough to read or copy.
 */
export function TransactionResultProvider({ children }: { children: React.ReactNode }) {
  const [result, setResult] = useState<TransactionResult | null>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const showResult = useCallback((next: TransactionResult) => {
    setResult(next);
    setCopied(false);
    setOpen(true);
  }, []);

  async function handleCopyHash() {
    if (!result?.hash) return;
    await navigator.clipboard.writeText(result.hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <TransactionResultContext.Provider value={{ showResult }}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-start gap-2">
              {result?.success ? (
                <CheckCircle2Icon className="size-5 shrink-0 text-guard-pass" />
              ) : (
                <XCircleIcon className="size-5 shrink-0 text-guard-fail" />
              )}
              <span className="min-w-0 flex-1 break-words">{result?.title}</span>
            </DialogTitle>
            {result?.description && (
              <DialogDescription>{result.description}</DialogDescription>
            )}
          </DialogHeader>

          {result?.hash && (
            <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-border bg-muted/40 p-3">
              <span className="text-xs text-muted-foreground">Transaction hash</span>
              <div className="flex min-w-0 items-center gap-2">
                <code className="min-w-0 flex-1 truncate font-data text-xs">{result.hash}</code>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0"
                  onClick={handleCopyHash}
                >
                  <CopyIcon className="size-3.5" />
                  <span className="sr-only">Copy transaction hash</span>
                </Button>
              </div>
              {copied && <span className="text-xs text-guard-pass">Copied</span>}
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
            {result?.hash && (
              <Button
                variant="outline"
                render={
                  <a
                    href={`https://stellar.expert/explorer/testnet/tx/${result.hash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                View on stellar.expert
                <ExternalLinkIcon className="size-3.5" />
              </Button>
            )}
            <Button onClick={() => setOpen(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TransactionResultContext.Provider>
  );
}

export function useTransactionResult() {
  const ctx = useContext(TransactionResultContext);
  if (!ctx) {
    throw new Error("useTransactionResult must be used within TransactionResultProvider");
  }
  return ctx;
}
