"use client";

import { restoreClassic } from "@/lib/training-path-progress";
import { restoreReviews } from "@/lib/training-spaced-repetition";
import { clearLocalAccountData } from "@/lib/local-account-storage";
import {
  PROGRESSION_SYNC_METADATA_VERSION,
  SYNC_DOMAINS,
  type DomainSyncCursors,
  type SyncDomain,
  type SyncMetadata,
} from "@/lib/progression-cloud-sync-types";

const ACTIVE_PROGRESSION_USER_KEY = "yourline.progression.active-user.v1";
const PROGRESSION_SYNC_METADATA_KEY = "yourline.progression.sync-meta.v1";

export function createDomainSyncCursors(
  defaultValue: number | null = null,
): DomainSyncCursors {
  return {
    user_progress: defaultValue,
    user_lesson_stars: defaultValue,
    user_weak_queue: defaultValue,
    user_daily_quest_days: defaultValue,
  };
}

function normalizeSyncCursorValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeDomainSyncCursors(
  value: unknown,
  fallbackValue: number | null,
): DomainSyncCursors {
  const fallback = createDomainSyncCursors(fallbackValue);
  if (!value || typeof value !== "object") return fallback;

  const source = value as Partial<Record<SyncDomain, unknown>>;
  const next = createDomainSyncCursors(fallbackValue);
  for (const domain of SYNC_DOMAINS) {
    const parsed = normalizeSyncCursorValue(source[domain]);
    // An explicit null means this domain has never synced successfully.
    next[domain] = source[domain] === null ? null : parsed ?? fallback[domain];
  }
  return next;
}

export function readActiveProgressionUser(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(ACTIVE_PROGRESSION_USER_KEY);
    return value && value.trim().length > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeActiveProgressionUser(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_PROGRESSION_USER_KEY, userId);
  } catch {
    // Ignore localStorage write issues.
  }
}

function resetLocalProgressionStateForAccountSwitch(): void {
  clearLocalAccountData();
}

export function ensureLocalProgressionScope(userId: string): void {
  const previousUserId = readActiveProgressionUser();
  if (previousUserId === userId) return;
  resetLocalProgressionStateForAccountSwitch();
  writeActiveProgressionUser(userId);
  if (readActiveProgressionUser() === userId) {
    restoreClassic(userId);
    restoreReviews(userId);
  }
}

function createDefaultSyncMetadata(): SyncMetadata {
  return {
    version: PROGRESSION_SYNC_METADATA_VERSION,
    lastPullAt: null,
    lastPushAt: null,
    syncVersion: 0,
    lastPullAtByDomain: createDomainSyncCursors(null),
    lastPushAtByDomain: createDomainSyncCursors(null),
  };
}

export function readSyncMetadata(): SyncMetadata {
  if (typeof window === "undefined") {
    return createDefaultSyncMetadata();
  }

  try {
    const raw = window.localStorage.getItem(PROGRESSION_SYNC_METADATA_KEY);
    if (!raw) {
      return createDefaultSyncMetadata();
    }

    const parsed = JSON.parse(raw) as Partial<SyncMetadata> & {
      lastPullAtByDomain?: unknown;
      lastPushAtByDomain?: unknown;
    };
    const lastPullAt = normalizeSyncCursorValue(parsed.lastPullAt);
    const lastPushAt = normalizeSyncCursorValue(parsed.lastPushAt);

    const lastPullAtByDomain = normalizeDomainSyncCursors(
      parsed.lastPullAtByDomain,
      lastPullAt,
    );
    const lastPushAtByDomain = normalizeDomainSyncCursors(
      parsed.lastPushAtByDomain,
      lastPushAt,
    );

    return {
      version: PROGRESSION_SYNC_METADATA_VERSION,
      lastPullAt,
      lastPushAt,
      syncVersion:
        typeof parsed.syncVersion === "number" &&
        Number.isFinite(parsed.syncVersion)
          ? Math.max(0, Math.floor(parsed.syncVersion))
          : 0,
      lastPullAtByDomain,
      lastPushAtByDomain,
    };
  } catch {
    return createDefaultSyncMetadata();
  }
}

export function writeSyncMetadata(next: SyncMetadata): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PROGRESSION_SYNC_METADATA_KEY,
      JSON.stringify(next),
    );
  } catch {
    // ignore localStorage failures
  }
}

export function updateSyncMetadata(
  updater: (previous: SyncMetadata) => SyncMetadata,
): void {
  const previous = readSyncMetadata();
  writeSyncMetadata(updater(previous));
}
