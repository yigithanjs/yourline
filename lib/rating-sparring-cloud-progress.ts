"use client";

import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
import {
  RATING_SPARRING_BUCKETS,
  mergeRatingSparringProgressEntries,
  readAllRatingSparringProgress,
  type RatingSparringProgressEntry,
} from "@/lib/rating-sparring-progress";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { hasEnvVars } from "@/lib/utils";

type CloudRatingSparringRow = {
  bucket: number;
  outplayed: number;
  attempts: number;
  updated_at: string;
};

function canSyncRatingSparringProgress(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

function normalizeCloudRow(row: CloudRatingSparringRow): RatingSparringProgressEntry | null {
  const bucket = Number(row.bucket);
  if (!RATING_SPARRING_BUCKETS.includes(bucket)) return null;
  const updatedAt = Date.parse(row.updated_at);
  return {
    bucket,
    outplayed: Math.max(0, Math.floor(Number(row.outplayed))),
    attempts: Math.max(0, Math.floor(Number(row.attempts))),
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
  };
}

function logRatingSparringSyncWarning(message: string, error: unknown): void {
  if (process.env.NODE_ENV !== "production") {
    console.debug(`[rating-sparring-cloud-progress] ${message}`, error);
  }
}

async function fetchCloudEntries(userId: string): Promise<RatingSparringProgressEntry[]> {
  const supabase = createBrowserClient();
  const { data, error } = await supabase
    .from("user_rating_sparring_progress")
    .select("bucket, outplayed, attempts, updated_at")
    .eq("user_id", userId);
  if (error) throw error;
  return ((data ?? []) as CloudRatingSparringRow[])
    .map(normalizeCloudRow)
    .filter((entry): entry is RatingSparringProgressEntry => entry !== null);
}

async function pushLocalEntries(userId: string, entries: RatingSparringProgressEntry[]): Promise<void> {
  const rows = entries
    .filter((entry) => RATING_SPARRING_BUCKETS.includes(entry.bucket))
    .filter((entry) => entry.outplayed > 0 || entry.attempts > 0)
    .map((entry) => ({
      user_id: userId,
      bucket: entry.bucket,
      outplayed: Math.min(
        Math.max(0, Math.floor(entry.outplayed)),
        Math.max(0, Math.floor(entry.attempts)),
      ),
      attempts: Math.max(0, Math.floor(entry.attempts)),
    }));
  if (!rows.length) return;
  const supabase = createBrowserClient();
  const { error } = await supabase
    .from("user_rating_sparring_progress")
    .upsert(rows, { onConflict: "user_id,bucket" });
  if (error) throw error;
}

export async function syncRatingSparringProgressWithCloud(): Promise<{
  authenticated: boolean;
  entries: RatingSparringProgressEntry[];
}> {
  if (!canSyncRatingSparringProgress()) {
    return {
      authenticated: false,
      entries: readAllRatingSparringProgress(),
    };
  }

  const userId = await readBrowserSessionUserId();
  if (!userId) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[rating-sparring-cloud-progress] skipped sync: no browser session");
    }
    return {
      authenticated: false,
      entries: readAllRatingSparringProgress(),
    };
  }

  try {
    const cloudEntries = await fetchCloudEntries(userId);
    mergeRatingSparringProgressEntries(cloudEntries);
    const mergedLocalEntries = readAllRatingSparringProgress();
    await pushLocalEntries(userId, mergedLocalEntries);
    const entries = await fetchCloudEntries(userId);
    mergeRatingSparringProgressEntries(entries);
    if (process.env.NODE_ENV !== "production") {
      console.debug("[rating-sparring-cloud-progress] synced entries", entries.length);
    }
    return {
      authenticated: true,
      entries,
    };
  } catch (error) {
    logRatingSparringSyncWarning("sync failed", error);
    return {
      authenticated: true,
      entries: readAllRatingSparringProgress(),
    };
  }
}

export async function incrementRatingSparringCloudProgress(params: {
  bucket: number;
  outplayedDelta: number;
  attemptsDelta: number;
}): Promise<RatingSparringProgressEntry | null> {
  if (!canSyncRatingSparringProgress()) return null;
  const userId = await readBrowserSessionUserId();
  if (!userId) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[rating-sparring-cloud-progress] skipped increment: no browser session");
    }
    return null;
  }

  try {
    const supabase = createBrowserClient();
    const { data, error } = await supabase.rpc("increment_rating_sparring_progress", {
      p_bucket: params.bucket,
      p_outplayed_delta: Math.max(0, Math.floor(params.outplayedDelta)),
      p_attempt_delta: Math.max(0, Math.floor(params.attemptsDelta)),
    });
    if (error) throw error;
    const rows = (data ?? []) as CloudRatingSparringRow[];
    const entry = rows[0] ? normalizeCloudRow(rows[0]) : null;
    if (entry) {
      mergeRatingSparringProgressEntries([entry]);
    }
    if (process.env.NODE_ENV !== "production") {
      console.debug("[rating-sparring-cloud-progress] incremented entry", entry);
    }
    return entry;
  } catch (error) {
    logRatingSparringSyncWarning("increment failed", error);
    return null;
  }
}
