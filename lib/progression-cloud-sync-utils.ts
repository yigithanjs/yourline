"use client";

import type { WeakPositionReview } from "@/lib/training-spaced-repetition";
import type {
  CloudProgressCounters,
  LocalProgressRow,
} from "@/lib/progression-cloud-sync-types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export function toIsoTimestamp(value: number): string {
  const safe = Number.isFinite(value) ? value : Date.now();
  return new Date(safe).toISOString();
}

export function getSyncErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function shouldSuppressProgressionSyncWarning(error: unknown): boolean {
  const message = getSyncErrorMessage(error);
  if (
    /failed to fetch/i.test(message) ||
    /networkerror/i.test(message) ||
    /load failed/i.test(message)
  ) {
    return true;
  }
  if (
    typeof DOMException !== "undefined" &&
    error instanceof DOMException &&
    error.name === "AbortError"
  ) {
    return true;
  }
  return false;
}

export function logProgressionSyncWarning(scope: string, error: unknown): void {
  if (shouldSuppressProgressionSyncWarning(error)) {
    if (process.env.NODE_ENV !== "production") {
      console.debug(
        `[progression-cloud-sync] suppressed ${scope}`,
        getSyncErrorMessage(error),
      );
    }
    return;
  }

  console.warn(`[progression-cloud-sync] ${scope}`, error);
}

export function toDeltaSinceMs(
  lastSyncedAt: number | null,
  skewMs: number,
): number | null {
  if (typeof lastSyncedAt !== "number" || !Number.isFinite(lastSyncedAt)) {
    return null;
  }
  return Math.max(0, Math.floor(lastSyncedAt - skewMs));
}

export function toDeltaSinceIso(
  lastSyncedAt: number | null,
  skewMs: number,
): string | null {
  const sinceMs = toDeltaSinceMs(lastSyncedAt, skewMs);
  return sinceMs === null ? null : toIsoTimestamp(sinceMs);
}

export function shouldIncludeLocalRowByUpdatedAt(
  updatedAt: number,
  sincePushAt: number | null,
  forceFull: boolean,
): boolean {
  if (forceFull || sincePushAt === null) return true;
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return true;
  return updatedAt >= sincePushAt;
}

export function toTimestampMs(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function toNonNegativeInt(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.floor(numeric));
}

export function toBoundedAccuracy(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, numeric));
}

export function toBoundedStars(value: unknown): 0 | 1 | 2 | 3 {
  const numeric = toNonNegativeInt(value);
  if (numeric >= 3) return 3;
  if (numeric === 2) return 2;
  if (numeric === 1) return 1;
  return 0;
}

export function toDayKeyTimestamp(dayKey: string | null | undefined): number {
  if (!dayKey) return 0;
  const parsed = Date.parse(`${dayKey}T00:00:00`);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function normalizeString(
  value: string | null | undefined,
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeWeakQueueItem(
  item: WeakPositionReview,
): WeakPositionReview {
  return {
    ...item,
    positionId: item.positionId.trim(),
    deletedAt:
      typeof item.deletedAt === "number" &&
      Number.isFinite(item.deletedAt) &&
      item.deletedAt > 0
        ? item.deletedAt
        : null,
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : 0,
  };
}

export function toCloudProgressCounter(
  row: LocalProgressRow,
): CloudProgressCounters {
  return {
    totalSessions: row.totalSessions,
    sessionsThisWeek: row.sessionsThisWeek,
    sessionsWeekKey: row.sessionsWeekKey,
  };
}
