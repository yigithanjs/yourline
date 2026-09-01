"use client";

import {
  fetchRatingProgress,
  incrementRatingProgress,
  pushRatingProgress,
} from "@/lib/api/rating-progress-client";
import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
import {
  mergeRatingSparringProgressEntries,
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

export async function syncRatingSparringProgressWithCloud(): Promise<{
  authenticated: boolean;
  entries: RatingSparringProgressEntry[];
}> {
  if (!canSyncRatingSparringProgress()) {
    return { authenticated: false, entries: readAllRatingSparringProgress() };
  }
  const userId = await readBrowserSessionUserId();
  if (!userId) {
    return { authenticated: false, entries: readAllRatingSparringProgress() };
  }

  try {
    mergeRatingSparringProgressEntries(await fetchRatingProgress("standard"));
    const entries = await pushRatingProgress(
      "standard",
      readAllRatingSparringProgress(),
    );
    mergeRatingSparringProgressEntries(entries);
    return { authenticated: true, entries };
  } catch (error) {
    logRatingSparringSyncWarning("sync failed", error);
    return { authenticated: true, entries: readAllRatingSparringProgress() };
  }
}

export async function incrementRatingSparringCloudProgress(params: {
  bucket: number;
  outplayedDelta: number;
  attemptsDelta: number;
}): Promise<RatingSparringProgressEntry | null> {
  if (!canSyncRatingSparringProgress()) return null;
  const userId = await readBrowserSessionUserId();
  if (!userId) return null;

  try {
    const entry = await incrementRatingProgress("standard", {
      attemptsDelta: Math.max(0, Math.floor(params.attemptsDelta)),
      bucket: params.bucket,
      outplayedDelta: Math.max(0, Math.floor(params.outplayedDelta)),
    });
    if (entry) mergeRatingSparringProgressEntries([entry]);
    return entry;
  } catch (error) {
    logRatingSparringSyncWarning("increment failed", error);
    return null;
  }
}
