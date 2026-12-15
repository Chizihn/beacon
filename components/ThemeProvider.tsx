"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

/** `.dark` already existed in globals.css with a full token set —
 * nothing was ever setting it. `attribute="class"` matches the
 * `@custom-variant dark (&:is(.dark *))` selector globals.css
 * already declares. */
export function ThemeProvider({
  children,
  ...props
}: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem {...props}>
      {children}
    </NextThemesProvider>
  );
}
