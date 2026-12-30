"use client";

import { readBrowserSessionUserId } from "@/lib/auth/browser-client";
import {
  applyMergedStateToLocal,
  buildLocalSnapshot,
} from "@/lib/progression-cloud-sync-local";
import {
  createDomainSyncCursors,
  ensureLocalProgressionScope,
  readActiveProgressionUser,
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

let syncTimerId: number | null = null;
let syncInFlight: Promise<void> | null = null;
type SyncJob = { owner: string; attempt: number };
let pendingSync: SyncJob | null = null;
const retryDelays = [5000, 30000, 120000];

function canSyncInThisRuntime(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

async function resolveCurrentUserId(): Promise<string | null> {
  if (!canSyncInThisRuntime()) return null;
  return readBrowserSessionUserId();
}

async function mergeCloudIntoLocal(userId: string): Promise<{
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
  const cloudPull = await fetchCloudSnapshot({ sinceByDomain }, undefined, userId);
  if (await resolveCurrentUserId() !== userId || readActiveProgressionUser() !== userId) throw new Error("Account changed during sync");
  // Include any reviews completed while the network request was in flight.
  const localSnapshot = buildLocalSnapshot(Date.now());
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

async function runProgressionCloudSync(job?: SyncJob): Promise<boolean> {
  if (!canSyncInThisRuntime()) return true;
  const userId = await resolveCurrentUserId();
  if (!userId) return true;
  if (job && (job.owner !== userId || readActiveProgressionUser() !== job.owner)) return true;
  ensureLocalProgressionScope(userId);
  const metadataBeforeSync = readSyncMetadata();

  const pullSyncedAt = Date.now();
  const pullResult = await mergeCloudIntoLocal(userId);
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
  // Never overwrite a domain whose current server state could not be read.
  if (!pullResult.pulledDomains.length) return false;
  const pushSyncedAt = Date.now();
  const pushResult = await pushMergedSnapshotToCloud(
    pullResult.merged,
    {
      domains: pullResult.pulledDomains,
      forceFull: pullResult.merged.diagnostics.conflictRows > 0,
      sincePushAtByDomain: metadataBeforeSync.lastPushAtByDomain,
    },
    undefined,
    userId,
  );
  if (await resolveCurrentUserId() !== userId || readActiveProgressionUser() !== userId) return true;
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
  return SYNC_DOMAINS.every(domain => pushResult.successfulDomains.includes(domain));
}

function schedule(job: SyncJob, delay: number) {
  if (syncTimerId !== null) window.clearTimeout(syncTimerId);
  syncTimerId = window.setTimeout(() => {
    syncTimerId = null;
    startSyncIfIdle(job);
  }, delay);
}

function startSyncIfIdle(job: SyncJob): void {
  if (job.owner !== readActiveProgressionUser()) return;
  if (syncInFlight) {
    pendingSync = job;
    return;
  }

  // Retry whole snapshots, never non-idempotent score increments. A new
  // result or reconnect takes priority over a delayed background retry.
  syncInFlight = runProgressionCloudSync(job)
    .catch((error) => {
      logProgressionSyncWarning("sync failed", error);
      return error?.status === 401 || error?.status === 403 || error?.status === 429;
    })
    .then(complete => {
      const delay = retryDelays[job.attempt];
      if (!complete && delay && !pendingSync && syncTimerId === null &&
          navigator.onLine !== false && job.owner === readActiveProgressionUser()) {
        schedule({ owner: job.owner, attempt: job.attempt + 1 }, delay);
      }
    })
    .finally(() => {
      syncInFlight = null;
      if (pendingSync) {
        const next = pendingSync;
        pendingSync = null;
        startSyncIfIdle(next);
      }
    });
}

export function requestProgressionCloudSync(delayMs = 300): void {
  if (!canSyncInThisRuntime()) return;
  const owner = readActiveProgressionUser();
  if (owner) schedule({ owner, attempt: 0 }, Math.max(0, Math.floor(delayMs)));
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
      reviewsAvailable: true,
    };
  }

  const userId = await resolveCurrentUserId();
  if (!userId) {
    return {
      progressCounters: null,
      appliedAnyCloudState: false,
      reviewsAvailable: true,
    };
  }
  ensureLocalProgressionScope(userId);

  const pulledAt = Date.now();
  const result = await mergeCloudIntoLocal(userId);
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
  return {
    progressCounters: result.progressCounters,
    reviewsAvailable: result.pulledDomains.includes("user_weak_queue"),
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
