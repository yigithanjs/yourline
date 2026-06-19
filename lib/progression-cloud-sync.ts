"use client";

import { trackProgressionSyncEvent } from "@/lib/analytics-events";
import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
import {
  applyMergedStateToLocal,
  buildLocalSnapshot,
} from "@/lib/progression-cloud-sync-local";
import {
  createDomainSyncCursors,
  ensureLocalProgressionScope,
  readSyncMetadata,
  updateSyncMetadata,
  writeSyncMetadata,
} from "@/lib/progression-cloud-sync-metadata";
import {
  mergeDailyQuestEntries,
  mergeSnapshots,
  mergeUserProgressRows,
  mergeWeakQueueItems,
} from "@/lib/progression-cloud-sync-merge";
import {
  fetchCloudSnapshot,
  pushMergedSnapshotToCloud,
} from "@/lib/progression-cloud-sync-transport";
import {
  PROGRESSION_SYNC_METADATA_VERSION,
  SYNC_DOMAINS,
  SYNC_PULL_DELTA_SKEW_MS,
  type ApplyLocalOutcome,
  type CloudProgressCounters,
  type MergeDiagnostics,
  type MergeOutcome,
  type ProgressionCloudPullResult,
  type SyncDomain,
} from "@/lib/progression-cloud-sync-types";
import {
  logProgressionSyncWarning,
  toCloudProgressCounter,
  toDeltaSinceIso,
} from "@/lib/progression-cloud-sync-utils";
import { ensureTrainingSessionTotalAtLeast } from "@/lib/training-session-storage";
import { hasEnvVars } from "@/lib/utils";

export type {
  CloudProgressCounters,
  ProgressionCloudPullResult,
} from "@/lib/progression-cloud-sync-types";

const USER_ID_CACHE_TTL_MS = 15_000;

let cachedUserId: { value: string | null; expiresAt: number } | null = null;
let syncTimerId: number | null = null;
let syncInFlight: Promise<void> | null = null;
let hasPendingSync = false;

function canSyncInThisRuntime(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

async function resolveCurrentUserId(): Promise<string | null> {
  if (!canSyncInThisRuntime()) return null;
  const now = Date.now();
  if (cachedUserId && cachedUserId.expiresAt > now) {
    return cachedUserId.value;
  }

  const value = await readBrowserSessionUserId();
  cachedUserId = { value, expiresAt: now + USER_ID_CACHE_TTL_MS };
  return value;
}

async function mergeCloudIntoLocal(
  userId: string,
  now: number,
): Promise<{
  merged: MergeOutcome;
  progressCounters: CloudProgressCounters;
  localApply: ApplyLocalOutcome;
  usedDeltaPull: boolean;
  pulledDomains: SyncDomain[];
}> {
  const metadata = readSyncMetadata();
  const sinceByDomain: Record<SyncDomain, string | null> = {
    user_progress: toDeltaSinceIso(
      metadata.lastPullAtByDomain.user_progress,
      SYNC_PULL_DELTA_SKEW_MS,
    ),
    user_lesson_stars: toDeltaSinceIso(
      metadata.lastPullAtByDomain.user_lesson_stars,
      SYNC_PULL_DELTA_SKEW_MS,
    ),
    user_weak_queue: toDeltaSinceIso(
      metadata.lastPullAtByDomain.user_weak_queue,
      SYNC_PULL_DELTA_SKEW_MS,
    ),
    user_daily_quest_days: toDeltaSinceIso(
      metadata.lastPullAtByDomain.user_daily_quest_days,
      SYNC_PULL_DELTA_SKEW_MS,
    ),
  };
  const localSnapshot = buildLocalSnapshot(now);
  const cloudPull = await fetchCloudSnapshot(userId, { sinceByDomain });
  const merged = mergeSnapshots(localSnapshot, cloudPull.snapshot);
  ensureTrainingSessionTotalAtLeast(merged.mergedProgress.totalSessions);
  const localApply = applyMergedStateToLocal(localSnapshot, merged);
  const usedDeltaPull = SYNC_DOMAINS.some(
    (domain) => sinceByDomain[domain] !== null,
  );

  return {
    merged,
    progressCounters: toCloudProgressCounter(merged.mergedProgress),
    localApply,
    usedDeltaPull,
    pulledDomains: cloudPull.successfulDomains,
  };
}

function trackPullAndConflictEvents(params: {
  localApply: ApplyLocalOutcome;
  diagnostics: MergeDiagnostics;
  durationMs: number;
}) {
  if (params.localApply.changedDomains.length > 0) {
    void trackProgressionSyncEvent({
      eventName: "progress_sync_pull_applied",
      changedDomains: params.localApply.changedDomains,
      affectedRows: params.localApply.changedRows,
      durationMs: params.durationMs,
    });
  }
  if (params.diagnostics.conflictRows > 0) {
    void trackProgressionSyncEvent({
      eventName: "progress_sync_conflict_resolved",
      changedDomains: params.diagnostics.conflictDomains,
      affectedRows: params.diagnostics.conflictRows,
      durationMs: params.durationMs,
    });
  }
}

function trackPushEvent(params: {
  changedDomains: SyncDomain[];
  affectedRows: number;
  durationMs: number;
}) {
  if (params.affectedRows <= 0) return;
  void trackProgressionSyncEvent({
    eventName: "progress_sync_push_applied",
    changedDomains: params.changedDomains,
    affectedRows: params.affectedRows,
    durationMs: params.durationMs,
  });
}

async function runProgressionCloudSync(): Promise<void> {
  if (!canSyncInThisRuntime()) return;
  const userId = await resolveCurrentUserId();
  if (!userId) return;
  ensureLocalProgressionScope(userId);
  const metadataBeforeSync = readSyncMetadata();

  const pullStartedAt = Date.now();
  const pullResult = await mergeCloudIntoLocal(userId, pullStartedAt);
  const pullDurationMs = Date.now() - pullStartedAt;
  const pullSyncedAt = Date.now();
  updateSyncMetadata((previous) => ({
    ...previous,
    version: PROGRESSION_SYNC_METADATA_VERSION,
    lastPullAt: pullSyncedAt,
    lastPullAtByDomain: (() => {
      const next = { ...previous.lastPullAtByDomain };
      pullResult.pulledDomains.forEach((domain) => {
        next[domain] = pullSyncedAt;
      });
      return next;
    })(),
    syncVersion: previous.syncVersion + 1,
  }));
  trackPullAndConflictEvents({
    localApply: pullResult.localApply,
    diagnostics: pullResult.merged.diagnostics,
    durationMs: pullDurationMs,
  });

  const pushStartedAt = Date.now();
  const pushResult = await pushMergedSnapshotToCloud(
    userId,
    pullResult.merged,
    {
      forceFull: pullResult.merged.diagnostics.conflictRows > 0,
      sincePushAtByDomain: metadataBeforeSync.lastPushAtByDomain,
    },
  );
  const pushDurationMs = Date.now() - pushStartedAt;
  const pushSyncedAt = Date.now();
  updateSyncMetadata((previous) => ({
    ...previous,
    version: PROGRESSION_SYNC_METADATA_VERSION,
    lastPushAt: pushSyncedAt,
    lastPushAtByDomain: (() => {
      const next = { ...previous.lastPushAtByDomain };
      pushResult.successfulDomains.forEach((domain) => {
        next[domain] = pushSyncedAt;
      });
      return next;
    })(),
    syncVersion: previous.syncVersion + 1,
  }));
  trackPushEvent({
    changedDomains: pushResult.changedDomains,
    affectedRows: pushResult.affectedRows,
    durationMs: pushDurationMs,
  });
}

function startSyncIfIdle(): void {
  if (syncInFlight) {
    hasPendingSync = true;
    return;
  }

  syncInFlight = runProgressionCloudSync()
    .catch((error) => {
      logProgressionSyncWarning("sync failed", error);
    })
    .finally(() => {
      syncInFlight = null;
      if (hasPendingSync) {
        hasPendingSync = false;
        startSyncIfIdle();
      }
    });
}

export function requestProgressionCloudSync(delayMs = 300): void {
  if (!canSyncInThisRuntime()) return;
  const safeDelay = Math.max(0, Math.floor(delayMs));
  if (syncTimerId !== null) {
    window.clearTimeout(syncTimerId);
  }
  syncTimerId = window.setTimeout(() => {
    syncTimerId = null;
    startSyncIfIdle();
  }, safeDelay);
}

export async function syncProgressionCloudNow(): Promise<void> {
  if (!canSyncInThisRuntime()) return;
  if (syncTimerId !== null) {
    window.clearTimeout(syncTimerId);
    syncTimerId = null;
  }
  await runProgressionCloudSync();
}

export async function pullProgressionCloudToLocal(): Promise<ProgressionCloudPullResult> {
  if (!canSyncInThisRuntime()) {
    return {
      progressCounters: null,
      appliedAnyCloudState: false,
    };
  }

  const userId = await resolveCurrentUserId();
  if (!userId) {
    return {
      progressCounters: null,
      appliedAnyCloudState: false,
    };
  }
  ensureLocalProgressionScope(userId);

  const startedAt = Date.now();
  const result = await mergeCloudIntoLocal(userId, startedAt);
  const durationMs = Date.now() - startedAt;
  const pulledAt = Date.now();
  updateSyncMetadata((previous) => ({
    ...previous,
    version: PROGRESSION_SYNC_METADATA_VERSION,
    lastPullAt: pulledAt,
    lastPullAtByDomain: (() => {
      const next = { ...previous.lastPullAtByDomain };
      result.pulledDomains.forEach((domain) => {
        next[domain] = pulledAt;
      });
      return next;
    })(),
    syncVersion: previous.syncVersion + 1,
  }));
  trackPullAndConflictEvents({
    localApply: result.localApply,
    diagnostics: result.merged.diagnostics,
    durationMs,
  });

  return {
    progressCounters: result.progressCounters,
    appliedAnyCloudState: result.localApply.changedDomains.length > 0,
  };
}

export const __testing__ = {
  buildLocalSnapshot,
  mergeUserProgressRows,
  mergeDailyQuestEntries,
  mergeWeakQueueItems,
  createDomainSyncCursors,
  readSyncMetadata,
  writeSyncMetadata,
};
