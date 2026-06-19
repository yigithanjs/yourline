"use client";

import { useEffect } from "react";
import {
  BOARD_THEMES,
  BOARD_THEME_KEY,
  BOARD_THEME_CLASSES,
  defaultBoardTheme,
  type BoardTheme,
  getBoardThemeBackground,
} from "@/lib/board-theme";

function applyTheme(theme: BoardTheme) {
  const root = document.documentElement;
  Object.values(BOARD_THEME_CLASSES).forEach((value) => root.classList.remove(value));
  const className = BOARD_THEME_CLASSES[theme] || BOARD_THEME_CLASSES[defaultBoardTheme];
  root.classList.add(className);
  root.setAttribute("data-board-theme", theme);

  const background = getBoardThemeBackground(theme);
  document.querySelectorAll("cg-board").forEach((node) => {
    const el = node as HTMLElement;
    el.style.setProperty("background", background, "important");
    el.style.setProperty("background-size", "25% 25%", "important");
  });
}

export function BoardThemeProvider() {
  useEffect(() => {
    const applyFromStorage = () => {
      const stored = (localStorage.getItem(BOARD_THEME_KEY) || defaultBoardTheme) as BoardTheme;
      const theme = BOARD_THEMES.includes(stored) ? stored : defaultBoardTheme;
      applyTheme(theme);
    };

    applyFromStorage();

    const observer = new MutationObserver(() => {
      applyFromStorage();
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const handleThemeChange = () => applyFromStorage();
    window.addEventListener("board-theme-change", handleThemeChange);
    window.addEventListener("storage", handleThemeChange);

    return () => {
      observer.disconnect();
      window.removeEventListener("board-theme-change", handleThemeChange);
      window.removeEventListener("storage", handleThemeChange);
    };
  }, []);

  return null;
}
