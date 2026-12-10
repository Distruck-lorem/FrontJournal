"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Beralih ke Light Mode" : "Beralih ke Dark Mode"}
      title={isDark ? "Light Glass Mode" : "Dark Glass Mode"}
      className={`liquid-pill h-8 w-8 sm:h-9 sm:w-auto px-0 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5 text-amber-300 shrink-0" />
          <span className="hidden lg:inline">Light</span>
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
          <span className="hidden lg:inline">Dark</span>
        </>
      )}
    </button>
  );
}
