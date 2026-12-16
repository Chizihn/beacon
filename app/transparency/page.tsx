import type { Metadata } from "next";
import { RwaTransparencyPanel } from "@/components/RwaTransparencyPanel";
import { VerifiableProofPanel } from "@/components/VerifiableProofPanel";

const TITLE = "Beacon — Transparency";
const DESCRIPTION = "Live mainnet prices for Centrifuge's tokenized RWA funds, no wallet required.";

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

export default function TransparencyPage() {
  return (
    <div className="flex flex-1 flex-col items-center bg-background">
      <main className="flex w-full max-w-2xl flex-1 flex-col items-center gap-8 px-6 py-16">
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="font-display text-4xl uppercase tracking-wide">Transparency</h1>
          <p className="max-w-md font-body text-sm leading-6 text-muted-foreground">
            Stellar&apos;s tokenized real-world-asset market is $3–5 billion; the
            lending pools that accept it as collateral hold on the order of $2
            million. Here&apos;s the real, live price data for two of those
            actual assets — verifiable by anyone, no wallet needed.
          </p>
        </div>
        <RwaTransparencyPanel />
        <VerifiableProofPanel />
      </main>
    </div>
  );
}
