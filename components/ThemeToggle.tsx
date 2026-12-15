"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  // next-themes can't know the real theme until after hydration (it
  // depends on localStorage/system preference, neither available on
  // the server) — rendering a placeholder until then avoids a
  // flash-of-wrong-icon, same class of bug as the wallet restore fix.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- this IS the sync-with-an-external-system case the rule allows: "mounted on the client" has no other signal than an effect firing once.
    setMounted(true);
  }, []);

  if (!mounted) return <Skeleton className="size-8" />;

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}
