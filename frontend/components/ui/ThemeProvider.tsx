"use client";

import { useEffect } from "react";
import { useUIStore } from "@/store/uiStore";

/**
 * Mounts once in the root layout. On first render it reads the saved theme
 * from localStorage and syncs it into uiStore. Subsequently it keeps the
 * <html> element's "dark" class in sync with uiStore.darkMode, and persists
 * every change back to localStorage.
 */
export default function ThemeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const darkMode = useUIStore((s) => s.darkMode);
  const initializeTheme = useUIStore((s) => s.initializeTheme);

  // Read persisted preference once on mount
  useEffect(() => {
    initializeTheme();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep <html class="dark"> in sync and persist the preference
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  return <>{children}</>;
}
