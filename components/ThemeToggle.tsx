"use client";

import { useEffect, useState } from "react";

const THEME_KEY = "theme";

/**
 * Dark/light switch. The initial class on <html> is set by the inline script
 * in app/layout.tsx (no flash); this component only reads and flips it.
 */
export default function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    const sync = () =>
      setDark(document.documentElement.classList.contains("dark"));
    sync();
    window.addEventListener("theme-change", sync);
    return () => window.removeEventListener("theme-change", sync);
  }, []);

  if (dark === null) {
    // Reserve space until we know the current theme (avoids hydration mismatch).
    return <span className="inline-block h-7 w-20" aria-hidden />;
  }

  return (
    <button
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem(THEME_KEY, next ? "dark" : "light");
        } catch {
          /* storage unavailable — class still applies for this session */
        }
        setDark(next);
        window.dispatchEvent(new Event("theme-change"));
      }}
      className="rounded border border-zinc-200 px-3 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-900"
    >
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}
