import type { Metadata } from "next";

const TITLE = "Beacon — Borrow History";
const DESCRIPTION =
  "A per-browser log of your Beacon borrows, each with the on-chain price guard's verdict at the time and a link to the real transaction.";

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

export default function HistoryLayout({ children }: LayoutProps<"/history">) {
  return children;
}
