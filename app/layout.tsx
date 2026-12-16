import type { Metadata } from "next";
import { Big_Shoulders, Public_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { WalletProvider } from "@/components/WalletProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SiteHeader } from "@/components/SiteHeader";
import { ConnectWalletDialogProvider } from "@/components/ConnectWalletDialog";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TransactionResultProvider } from "@/components/TransactionResultDialog";


const bigShoulders = Big_Shoulders({
  variable: "--font-big-shoulders",
  subsets: ["latin"],
  weight: "variable",
});

const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
  weight: "variable",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const SITE_URL = "https://beacon.chizihn.com";
const OG_IMAGE = "/beacon-icon.png";
const TAGLINE =
  "Borrow against tokenized RWA collateral on Stellar — no seed phrase, no gas, and a price guard enforced on-chain, where a modified frontend can't skip it.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Beacon",
  description: TAGLINE,
  openGraph: {
    title: "Beacon",
    description: TAGLINE,
    url: SITE_URL,
    siteName: "Beacon",
    images: [OG_IMAGE],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Beacon",
    description: TAGLINE,
    images: [OG_IMAGE],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${bigShoulders.variable} ${publicSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <WalletProvider>
            <TooltipProvider>
              <ConnectWalletDialogProvider>
                <TransactionResultProvider>
                  <SiteHeader />
                  {children}
                </TransactionResultProvider>
              </ConnectWalletDialogProvider>
            </TooltipProvider>
          </WalletProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
