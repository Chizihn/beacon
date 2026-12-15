"use client";

import { useRouter } from "next/navigation";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useConnectDialog } from "@/components/ConnectWalletDialog";
import { useWallet } from "@/components/WalletProvider";

/**
 * The landing page's hero, built as a "case file" — the same
 * stamp + manifest language the guard panel itself uses, applied one
 * level up, at the market the product exists because of. Not a
 * generic SaaS hero: the verdict stamp here ("UNDERUTILIZED") and
 * the ledger beneath it are the actual pitch, made visually literal
 * rather than argued in prose. Laid out as an actual two-column grid
 * — argument on the left, evidence on the right — instead of one
 * stacked column.
 */
export function MarketCaseFile() {
  const { open } = useConnectDialog();
  const { contractId } = useWallet();
  const router = useRouter();

  return (
    <section className="border-b border-border">
      <div className="mx-auto grid max-w-5xl gap-10 px-6 py-16 lg:grid-cols-12 lg:items-center">
        <div className="flex flex-col gap-5 lg:col-span-6">
          <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
            Case file — Stellar tokenized RWA market
          </span>
          <h1 className="font-display text-5xl uppercase leading-none tracking-wide sm:text-6xl">
            Beacon
          </h1>
          <p className="max-w-md font-body text-base leading-7 text-muted-foreground">
            A visible, on-chain-enforced price guard for borrowing against
            tokenized real-world assets. No seed phrase to hold them, and a
            guard that refuses the borrow itself — on-chain, not just in a
            frontend — if two independent oracles don&apos;t agree.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              size="lg"
              className="h-12"
              onClick={() => (contractId ? router.push("/app") : open())}
            >
              {contractId ? "Go to your dashboard" : "Connect and try it"}
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12"
              render={<a href="/transparency">See the live RWA prices</a>}
            />

          </div>
        </div>

        <div className="flex flex-col border border-border lg:col-span-6">
          {/* The market-level stamp */}
          <div className="flex w-full flex-col items-start justify-center gap-2 border-b border-border p-5">
            <Badge variant="outline" className="font-data uppercase tracking-wide">
              Market verdict
            </Badge>
            <span className="border-2 border-guard-fail px-3 py-1 font-display text-xl uppercase leading-none tracking-wide text-guard-fail">
              Underutilized
            </span>
          </div>

          {/* The manifest: the actual numbers behind the verdict */}
          <div className="flex-1 p-2">
            <Table>
              <TableBody>
                <TableRow>
                  <TableCell className="font-body">Tokenized RWA market on Stellar</TableCell>
                  <TableCell className="text-right font-data tabular-nums">$3–5B</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-body">Held in Blend&apos;s RWA-accepting pools</TableCell>
                  <TableCell className="text-right font-data tabular-nums">~$2M</TableCell>
                </TableRow>
                <TableRow>
                  <TableCell className="font-body">Actually at work in DeFi lending</TableCell>
                  <TableCell className="text-right font-data tabular-nums text-guard-fail">
                    &lt;0.1%
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
            <p className="px-4 pb-2 pt-3 font-data text-xs text-muted-foreground">
              Source: crypto.news, &quot;Stellar&apos;s $3B RWA market faces a
              $2M DeFi gap&quot; — the mechanism already works; almost nobody
              trusts it enough to use it. That&apos;s the gap this project
              closes.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
