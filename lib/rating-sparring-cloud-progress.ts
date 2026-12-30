"use client";
import { queueRatingSync } from "@/lib/rating-progress-queue";

import {
  fetchRatingProgress,
  incrementRatingProgress,
  pushRatingProgress,
} from "@/lib/api/rating-progress-client";
import { readBrowserSessionUserId } from "@/lib/auth/browser-client";
import {
  mergeRatingSparringProgressEntries,
  pendingRatingProgress,
  readAllRatingSparringProgress,
  type RatingSparringProgressEntry,
} from "@/lib/rating-sparring-progress";
import { hasEnvVars } from "@/lib/utils";

function canSyncRatingSparringProgress(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

function logRatingSparringSyncWarning(message: string, error: unknown): void {
  if (process.env.NODE_ENV !== "production") {
    console.debug(`[rating-sparring-cloud-progress] ${message}`, error);
  }
}

export async function syncRatingSparringProgressWithCloud(owner?: string | null): Promise<{
  authenticated: boolean;
  entries: RatingSparringProgressEntry[];
}> {
  if (!canSyncRatingSparringProgress()) {
    return { authenticated: false, entries: readAllRatingSparringProgress() };
  }
  // Capture before awaiting auth or the network. Subsequent plays have their own increment.
  const snapshot = owner ? readAllRatingSparringProgress(owner) : null;
  const userId = await readBrowserSessionUserId();
  if (!userId || (owner !== undefined && owner !== userId)) {
    return { authenticated: false, entries: readAllRatingSparringProgress() };
  }

  const local = snapshot ?? readAllRatingSparringProgress(userId);
  return queueRatingSync(userId, "standard", async () => {
    try {
      const remote = await fetchRatingProgress("standard", undefined, userId);
      mergeRatingSparringProgressEntries(remote, userId);
      const pending = pendingRatingProgress(local, remote);
      if (!pending.length) return { authenticated: true, entries: remote };
      const entries = await pushRatingProgress("standard", pending, undefined, userId);
      mergeRatingSparringProgressEntries(entries, userId);
      return { authenticated: true, entries };
    } catch (error) {
      logRatingSparringSyncWarning("sync failed", error);
      return { authenticated: true, entries: readAllRatingSparringProgress(userId) };
    }
  });
}

export async function incrementRatingSparringCloudProgress(params: {
  bucket: number;
  outplayedDelta: number;
  attemptsDelta: number;
}, owner?: string | null): Promise<RatingSparringProgressEntry | null> {
  if (!canSyncRatingSparringProgress()) return null;
  const userId = await readBrowserSessionUserId();
  if (!userId || (owner !== undefined && owner !== userId)) return null;

  return queueRatingSync(userId, "standard", async () => {
    try {
      const entry = await incrementRatingProgress("standard", {
        attemptsDelta: Math.max(0, Math.floor(params.attemptsDelta)),
        bucket: params.bucket,
        outplayedDelta: Math.max(0, Math.floor(params.outplayedDelta)),
      }, undefined, userId);
      if (entry) mergeRatingSparringProgressEntries([entry], userId);
      return entry;
    } catch (error) {
      logRatingSparringSyncWarning("increment failed", error);
      return null;
    }
  });
}
