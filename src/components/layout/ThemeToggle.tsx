"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

/**
 * The light/dark choice, kept on <html data-theme> and in localStorage. Every user of the hook follows the
 * attribute, so the header toggle and the phone "Ko'proq" sheet always agree.
 */
export function useTheme() {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const root = document.documentElement;
    if (!root.getAttribute("data-theme")) {
      const saved = localStorage.getItem("savdo_theme") as Theme | null;
      const initial = saved ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      root.setAttribute("data-theme", initial);
    }
    const sync = () => setThemeState(root.getAttribute("data-theme") === "dark" ? "dark" : "light");
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const next: Theme = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("savdo_theme", next);
  }

  return { theme, toggle };
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();

  return (
    <button
      onClick={toggle}
      className={
        className ??
        "flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-foreground hover:opacity-80"
      }
      aria-label="Mavzuni almashtirish"
    >
      {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
    </button>
  );
}
