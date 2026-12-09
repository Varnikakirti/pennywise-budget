import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "pennywise-theme";
const EVENT = "pennywise-theme-change";

function readTheme(): Theme {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/** Applies the saved theme to the page. Call from an effect (browser only). */
export function applySavedTheme(): void {
  document.documentElement.classList.toggle("dark", readTheme() === "dark");
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const sync = () => setThemeState(readTheme());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Preference just won't persist.
    }
    document.documentElement.classList.toggle("dark", next === "dark");
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { theme, setTheme };
}
