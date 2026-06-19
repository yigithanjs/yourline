"use client";

import { useEffect } from "react";
import { BOARD_THEMES, BOARD_THEME_KEY, defaultBoardTheme } from "@/lib/board-theme";

export function ThemeBootstrap() {
  useEffect(() => {
    try {
      const stored = localStorage.getItem(BOARD_THEME_KEY);
      const theme =
        stored && BOARD_THEMES.includes(stored as (typeof BOARD_THEMES)[number])
          ? stored
          : defaultBoardTheme;
      document.documentElement.setAttribute("data-board-theme", theme);
    } catch {
      document.documentElement.setAttribute("data-board-theme", defaultBoardTheme);
    }
  }, []);

  return null;
}
