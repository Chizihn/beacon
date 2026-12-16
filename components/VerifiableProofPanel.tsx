"use client";

import { useEffect, useState } from "react";
import { TESTNET, MAINNET } from "@/lib/config";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";

const PQ_ACCOUNT_ADDRESS = "CCO4JCJZOCR7GM23BQMMBHTUIVJKN22OLW35ZZAOQQ7HCZQW3W6YHOBA";
const PQ_SIGNER_PROOF_ADDRESS = "CCPBT4SB3SN73FITHUVMG5A46SNG62TJ2454FIW4Z7HZ5HRPRPPD6K7J";
const PQ_BORROW_TX = "336b085ec637fb141a9074385874d1396400f9143da8d8e8d775d00067f36b52";
const PQ_PROOF_TX = "03a3b08114d1dc199135dbcd9b63ef833acfd0a13ffc3016b561f882679f5e62";

type PqPosition = {
  ethCollateral: string;
  usdcDebt: string;
};

function format7d(raw: string): string {
  const value = Number(BigInt(raw)) / 1e7;
  return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function shortId(id: string): string {
  return `${id.slice(0, 6)}…${id.slice(-6)}`;
}

const DEPLOYED_CONTRACTS = [
  {
    label: "Price guard (Reflector + RedStone)",
    network: "testnet" as const,
    address: TESTNET.contracts.priceGuard,
  },
  {
    label: "Guarded borrow router",
    network: "testnet" as const,
    address: TESTNET.contracts.guardedBorrow,
  },
  {
    label: "Private Blend pool",
    network: "testnet" as const,
    address: TESTNET.contracts.privateBlend.pool,
  },
  {
    label: "OpenZeppelin SpendingLimitPolicy",
    network: "testnet" as const,
    address: TESTNET.smartAccount.spendingLimitPolicy,
  },
  {
    label: "ML-DSA-44 smart account (pq-account)",
    network: "testnet" as const,
    address: PQ_ACCOUNT_ADDRESS,
  },
  {
    label: "ML-DSA-44 host proof (pq-signer-proof)",
    network: "testnet" as const,
    address: PQ_SIGNER_PROOF_ADDRESS,
  },
  {
    label: "RedStone deJAAA feed",
    network: "public" as const,
    address: MAINNET.redstoneRwaFeeds.deJAAA,
  },
  {
    label: "RedStone deJTRSY feed",
    network: "public" as const,
    address: MAINNET.redstoneRwaFeeds.deJTRSY,
  },
] as const;

const MCP_TOOLS = [
  { name: "check_price_guard", kind: "read", note: "Reflector + RedStone spread & staleness verdict" },
  { name: "get_position", kind: "read", note: "Wallet balances and live Blend collateral/debt" },
  { name: "agent_borrow", kind: "write", note: "Headless Ed25519 borrow capped by SpendingLimitPolicy" },
  { name: "agent_repay", kind: "write", note: "Headless Ed25519 repay/withdraw within separate cap" },
] as const;

/**
 * Surfaces the on-chain evidence judges otherwise have to dig into
 * README.md or CLI scripts to verify: live ML-DSA-44 smart-account
 * state (`pq-account` from Protocol 30 "Bell"), direct stellar.expert
 * links for every deployed contract, and the MCP tool surface.
 */
export function VerifiableProofPanel() {
  const [pqPosition, setPqPosition] = useState<PqPosition | null>(null);
  const [pqError, setPqError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/positions/${PQ_ACCOUNT_ADDRESS}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.error) {
          setPqError(json.error);
          return;
        }
        const ethToken = json.tokens?.eth;
        const usdcToken = json.tokens?.usdc;
        setPqPosition({
          ethCollateral: String(json.position?.collateral?.[ethToken] ?? "0"),
          usdcDebt: String(json.position?.liabilities?.[usdcToken] ?? "0"),
        });
      })
      .catch((err) => {
        if (!cancelled) setPqError(err instanceof Error ? err.message : "Failed to load");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="flex w-full flex-col gap-6">
      {/* Post-quantum ML-DSA-44 account live proof */}
      <div className="flex w-full flex-col gap-3 border border-border p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-lg uppercase tracking-wide">
            Post-quantum smart account (Protocol 30)
          </span>
          <Badge variant="outline" className="font-data">
            ML-DSA-44 only · testnet
          </Badge>
        </div>
        <p className="font-body text-sm text-muted-foreground">
          A standalone Soroban <code>CustomAccountInterface</code> contract whose{" "}
          <code>__check_auth</code> verifies NIST FIPS 204 ML-DSA-44 signatures via Protocol
          30&apos;s native host function — authorizing Beacon&apos;s real{" "}
          <code>guarded_borrow</code> with no passkey and no Ed25519 key.
        </p>

        <Table>
          <TableBody>
            <TableRow>
              <TableCell className="font-body">pq-account ETH collateral</TableCell>
              <TableCell className="text-right font-data tabular-nums">
                {pqPosition ? (
                  `${format7d(pqPosition.ethCollateral)} ETH`
                ) : pqError ? (
                  <span className="text-guard-fail">Unavailable</span>
                ) : (
                  <Skeleton className="ml-auto h-4 w-20" />
                )}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="font-body">pq-account USDC debt</TableCell>
              <TableCell className="text-right font-data tabular-nums">
                {pqPosition ? (
                  `${format7d(pqPosition.usdcDebt)} USDC`
                ) : pqError ? (
                  <span className="text-guard-fail">Unavailable</span>
                ) : (
                  <Skeleton className="ml-auto h-4 w-20" />
                )}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <div className="flex flex-wrap gap-4 font-data text-xs">
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${PQ_BORROW_TX}`}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline-offset-4 hover:underline"
          >
            pq-account guarded_borrow tx ↗
          </a>
          <a
            href={`https://stellar.expert/explorer/testnet/tx/${PQ_PROOF_TX}`}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline-offset-4 hover:underline"
          >
            ml_dsa_44_verify proof tx ↗
          </a>
        </div>
      </div>

      {/* Deployed contracts manifest */}
      <div className="flex w-full flex-col gap-3 border border-border p-5">
        <div className="flex items-center justify-between">
          <span className="font-display text-lg uppercase tracking-wide">
            Deployed contracts
          </span>
          <Badge variant="outline" className="font-data">
            On-chain addresses
          </Badge>
        </div>
        <Table>
          <TableBody>
            {DEPLOYED_CONTRACTS.map((item) => (
              <TableRow key={item.address}>
                <TableCell className="font-body">{item.label}</TableCell>
                <TableCell className="text-right font-data text-xs">
                  <a
                    href={`https://stellar.expert/explorer/${item.network}/contract/${item.address}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-accent underline-offset-4 hover:underline"
                  >
                    {shortId(item.address)} ↗
                  </a>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* AI agent MCP surface */}
      <div className="flex w-full flex-col gap-3 border border-border p-5">
        <div className="flex items-center justify-between">
          <span className="font-display text-lg uppercase tracking-wide">
            AI agent MCP server
          </span>
          <Badge variant="outline" className="font-data">
            mcp-server/index.mjs
          </Badge>
        </div>
        <p className="font-body text-sm text-muted-foreground">
          Any MCP-compatible agent can inspect the guard, read positions, and submit
          policy-capped borrow/repay transactions directly over stdio without browser keys.
        </p>
        <Table>
          <TableBody>
            {MCP_TOOLS.map((tool) => (
              <TableRow key={tool.name}>
                <TableCell className="font-data text-xs">{tool.name}</TableCell>
                <TableCell className="font-body text-xs text-muted-foreground">
                  {tool.note}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
