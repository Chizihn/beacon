import type { Metadata } from "next";

// Dev-only preview page, not linked from the real product — excluded
// from indexing rather than given a public-facing description.
export const metadata: Metadata = {
  title: "Beacon — Dev Preview",
  robots: { index: false, follow: false },
};

export default function DialogPreviewLayout({
  children,
}: LayoutProps<"/dev/dialog-preview">) {
  return children;
}
