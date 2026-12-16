"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useWallet } from "@/components/WalletProvider";
import { useConnectDialog } from "@/components/ConnectWalletDialog";
import { ThemeToggle } from "@/components/ThemeToggle";

function truncate(address: string) {
  return `${address.slice(0, 5)}…${address.slice(-4)}`;
}

const NAV_LINKS = [
  { href: "/app", label: "Borrow" },
  { href: "/app/repay", label: "Repay" },
  { href: "/history", label: "History" },
  { href: "/faucet", label: "Faucet" },
  { href: "/transparency", label: "Transparency" },
] as const;

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      {NAV_LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "border-b-2 border-accent font-body text-sm font-medium text-foreground"
                : "border-b-2 border-transparent font-body text-sm text-muted-foreground hover:text-foreground"
            }
          >
            {link.label}
          </Link>
        );
      })}
    </>
  );
}

function WalletStatus() {
  const { contractId, isRestoring, disconnectWallet } = useWallet();
  const { open } = useConnectDialog();

  if (isRestoring) return <Skeleton className="h-9 w-28" />;
  if (contractId) {
    return (
      <div className="flex items-center gap-2">
        <code className="font-data text-xs text-muted-foreground">{truncate(contractId)}</code>
        <Button variant="destructive" size="sm" onClick={disconnectWallet}>
          Disconnect
        </Button>
      </div>
    );
  }
  return (
    <Button size="sm" onClick={open}>
      Connect wallet
    </Button>
  );
}

/** Persistent nav — sharp bottom border, no shadow, no rounded pill
 * links. Wallet state lives here too, so it reads the same way on
 * every page instead of only appearing wherever the borrow flow
 * happens to be mounted. Below `md`, nav links, the testnet badge and
 * wallet status collapse into a slide-out menu instead of wrapping
 * or overflowing the row — only the logo and theme toggle stay in
 * the bar itself at every width. */
export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6 sm:py-4">
      <Link href="/" className="flex shrink-0 items-center gap-0.5">
        <Image src="/beacon-icon.png" alt="" width={28} height={25} priority />
        <span className="font-display text-lg uppercase tracking-wide sm:text-xl">Beacon</span>
      </Link>

      <nav className="hidden items-center gap-6 md:flex">
        <NavLinks />
        <Badge variant="outline" className="font-data">
          Stellar testnet
        </Badge>
        <ThemeToggle />
        <WalletStatus />
      </nav>

      <div className="flex items-center gap-2 md:hidden">
        <ThemeToggle />
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            render={
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            }
          />
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle className="font-display uppercase tracking-wide">Menu</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-5 px-4">
              <div className="flex flex-col gap-3">
                <NavLinks onNavigate={() => setMenuOpen(false)} />
              </div>
              <Badge variant="outline" className="w-fit font-data">
                Stellar testnet
              </Badge>
              <WalletStatus />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
