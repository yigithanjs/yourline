"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { UiLocale } from "@/lib/ui-locale";

export type UiTextKey =
  | "nav.quick_play"
  | "nav.quick_play_resets_in"
  | "nav.category_main_modes"
  | "nav.category_train"
  | "nav.category_tools"
  | "nav.classic"
  | "nav.training_path"
  | "nav.stats"
  | "nav.rating_sparring"
  | "nav.guess_the_move"
  | "nav.your_games"
  | "nav.analysis_board"
  | "nav.loading"
  | "nav.no_saved_analyses"
  | "nav.expand_saved_analyses"
  | "nav.collapse_saved_analyses"
  | "nav.analysis_snapshot_menu"
  | "nav.rename"
  | "nav.delete"
  | "nav.open_menu"
  | "nav.expand_sidebar"
  | "nav.collapse_sidebar"
  | "nav.rename_analysis_prompt"
  | "nav.delete_analysis_confirm"
  | "profile.guest"
  | "profile.settings"
  | "profile.log_out"
  | "profile.log_in"
  | "profile.sign_up";

type UiDictionary = Record<UiTextKey, string>;

const EN_DICTIONARY: UiDictionary = {
  "nav.quick_play": "Daily Set",
  "nav.quick_play_resets_in": "Resets in",
  "nav.category_main_modes": "Main Modes",
  "nav.category_train": "Practice",
  "nav.category_tools": "Workspace",
  "nav.classic": "Yourline Classic",
  "nav.training_path": "Mastery Path",
  "nav.stats": "Review Lab",
  "nav.rating_sparring": "Rating Sparring",
  "nav.guess_the_move": "Guess the Move",
  "nav.your_games": "Your Games",
  "nav.analysis_board": "Analysis Board",
  "nav.loading": "Loading...",
  "nav.no_saved_analyses": "No saved analyses",
  "nav.expand_saved_analyses": "Show saved analyses",
  "nav.collapse_saved_analyses": "Hide saved analyses",
  "nav.analysis_snapshot_menu": "Analysis options",
  "nav.rename": "Rename",
  "nav.delete": "Delete",
  "nav.open_menu": "Open menu",
  "nav.expand_sidebar": "Expand sidebar",
  "nav.collapse_sidebar": "Collapse sidebar",
  "nav.rename_analysis_prompt": "Rename analysis:",
  "nav.delete_analysis_confirm": "Delete this saved analysis?",
  "profile.guest": "Guest",
  "profile.settings": "Settings",
  "profile.log_out": "Log out",
  "profile.log_in": "Log in",
  "profile.sign_up": "Sign up",
};

type UiLocaleContextValue = {
  locale: UiLocale;
  setLocale: (next: UiLocale) => void;
  t: (key: UiTextKey) => string;
};

const UiLocaleContext = createContext<UiLocaleContextValue | null>(null);

export function UiLocaleProvider({ children }: { children: ReactNode }) {
  const value = useMemo<UiLocaleContextValue>(() => {
    return {
      locale: "en",
      setLocale: () => {
        // English-only UI.
      },
      t: (key) => EN_DICTIONARY[key] ?? key,
    };
  }, []);

  return <UiLocaleContext.Provider value={value}>{children}</UiLocaleContext.Provider>;
}

export function useUiLocale() {
  const context = useContext(UiLocaleContext);
  if (!context) {
    throw new Error("useUiLocale must be used inside UiLocaleProvider");
  }
  return context;
}
