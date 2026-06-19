export type UiLocale = "en" | "tr" | "fr" | "hi";

export const SUPPORTED_UI_LOCALES: UiLocale[] = ["en"];
export const UI_LOCALE_STORAGE_KEY = "yourline.ui-locale.v1";
export const UI_LOCALE_CHANGE_EVENT = "yourline.ui-locale.change";

export const UI_LOCALE_LABELS: Record<"en", string> = {
  en: "English",
};

export function normalizeUiLocale(value: string | null | undefined): UiLocale {
  if (value === "en") return "en";
  return "en";
}

export function readUiLocale(): UiLocale {
  if (typeof window === "undefined") return "en";
  try {
    return normalizeUiLocale(window.localStorage.getItem(UI_LOCALE_STORAGE_KEY));
  } catch {
    return "en";
  }
}

export function writeUiLocale(locale: UiLocale): UiLocale {
  const next = normalizeUiLocale(locale);
  if (typeof window === "undefined") return next;

  try {
    window.localStorage.setItem(UI_LOCALE_STORAGE_KEY, next);
  } catch {
    // Ignore storage failures.
  }

  window.dispatchEvent(new Event(UI_LOCALE_CHANGE_EVENT));
  return next;
}
