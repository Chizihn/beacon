import type { Metadata } from "next";

const TITLE = "Beacon — Repay";
const DESCRIPTION =
  "Repay borrowed USDC and withdraw collateral from your Beacon position on Stellar, in one on-chain transaction.";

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

export default function RepayLayout({ children }: LayoutProps<"/app/repay">) {
  return children;
}
