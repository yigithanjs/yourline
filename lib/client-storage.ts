import { emitDashboardTrainingDataRefresh } from "@/lib/dashboard-data-events";

export type StorageWarningReason =
  | "invalid_json"
  | "invalid_shape"
  | "write_failed"
  | "remove_failed";

export type StorageWarningDetail = {
  key: string;
  reason: StorageWarningReason;
  message?: string;
};

export const STORAGE_WARNING_EVENT = "yourline:storage-warning";

function emitStorageWarning(detail: StorageWarningDetail) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent<StorageWarningDetail>(STORAGE_WARNING_EVENT, { detail }),
    );
  } catch {
    // ignore custom-event failures
  }
}

export function canUseClientStorage(): boolean {
  try {
    return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
  } catch {
    return false;
  }
}

export function readStorageText(key: string): string | null {
  if (!canUseClientStorage()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorageText(key: string, value: string): boolean {
  if (!canUseClientStorage()) return false;
  try {
    window.localStorage.setItem(key, value);
    emitDashboardTrainingDataRefresh();
    return true;
  } catch (error) {
    emitStorageWarning({
      key,
      reason: "write_failed",
      message: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

export function removeStorageKey(key: string): void {
  if (!canUseClientStorage()) return;
  try {
    window.localStorage.removeItem(key);
    emitDashboardTrainingDataRefresh();
  } catch (error) {
    emitStorageWarning({
      key,
      reason: "remove_failed",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export function readStorageJson<T>(
  key: string,
  options: {
    fallback: T;
    validate?: (value: unknown) => value is T;
    clearOnCorrupt?: boolean;
  },
): T {
  const raw = readStorageText(key);
  if (!raw) return options.fallback;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (options.validate && !options.validate(parsed)) {
      if (options.clearOnCorrupt ?? true) {
        removeStorageKey(key);
      }
      emitStorageWarning({ key, reason: "invalid_shape" });
      return options.fallback;
    }
    return parsed as T;
  } catch (error) {
    if (options.clearOnCorrupt ?? true) {
      removeStorageKey(key);
    }
    emitStorageWarning({
      key,
      reason: "invalid_json",
      message: error instanceof Error ? error.message : String(error),
    });
    return options.fallback;
  }
}

export function writeStorageJson<T>(key: string, value: T): boolean {
  try {
    return writeStorageText(key, JSON.stringify(value));
  } catch (error) {
    emitStorageWarning({
      key,
      reason: "write_failed",
      message: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}
