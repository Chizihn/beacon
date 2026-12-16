import type { Metadata } from "next";

const TITLE = "Beacon — Borrow";
const DESCRIPTION =
  "Supply ETH or BTC as collateral and borrow USDC on Stellar, gated by an on-chain price guard that refuses the borrow if oracles disagree or are stale.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
  },
  twitter: {
    card: "summary",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return children;
}
