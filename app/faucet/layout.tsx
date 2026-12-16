import type { Metadata } from "next";

const TITLE = "Beacon — Get Test Collateral";
const DESCRIPTION =
  "Mint mock ETH and BTC — testnet only, no real value — directly to your connected wallet, to try a real borrow.";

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

export default function FaucetLayout({ children }: LayoutProps<"/faucet">) {
  return children;
}
