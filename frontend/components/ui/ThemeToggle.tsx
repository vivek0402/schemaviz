"use client";

import { Moon, Sun } from "lucide-react";
import { useUIStore } from "@/store/uiStore";

export default function ThemeToggle() {
  const { darkMode, toggleDarkMode } = useUIStore();

  return (
    <button
      onClick={toggleDarkMode}
      className="p-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
      aria-label="Toggle dark mode"
    >
      <span className="relative block w-4 h-4">
        <span
          className={[
            "absolute inset-0 flex items-center justify-center transition-all duration-300",
            darkMode ? "opacity-100 rotate-0" : "opacity-0 rotate-90",
          ].join(" ")}
        >
          <Sun size={16} />
        </span>
        <span
          className={[
            "absolute inset-0 flex items-center justify-center transition-all duration-300",
            darkMode ? "opacity-0 -rotate-90" : "opacity-100 rotate-0",
          ].join(" ")}
        >
          <Moon size={16} />
        </span>
      </span>
    </button>
  );
}
