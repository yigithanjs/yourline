"use client";

import { isUuid } from "@/lib/progression-cloud-sync-utils";
import { apiJson } from "@/lib/api/client";
import type {
  ProgressionPushRequest,
  ProgressionPushResponse,
  ProgressionSnapshotResponse,
} from "@/lib/api/contracts/progression";
import {
  SYNC_DOMAINS,
  type CloudFetchOptions,
  type CloudFetchResult,
  type CloudPushOptions,
  type CloudPushResult,
  type MergeOutcome,
} from "@/lib/progression-cloud-sync-types";

function buildSnapshotPath(options: CloudFetchOptions): string {
  const params = new URLSearchParams();
  for (const domain of SYNC_DOMAINS) {
    const since = options.sinceByDomain[domain];
    if (since) params.set(domain, since);
  }
  const query = params.toString();
  return query ? `/api/progression/snapshot?${query}` : "/api/progression/snapshot";
}

export async function fetchCloudSnapshot(
  options: CloudFetchOptions,
  signal?: AbortSignal,
): Promise<CloudFetchResult> {
  const payload = await apiJson<ProgressionSnapshotResponse>(
    buildSnapshotPath(options),
    {
      cache: "no-store",
      fallbackMessage: "Could not load progression data.",
      signal,
    },
  );
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}

export async function pushMergedSnapshotToCloud(
  merged: MergeOutcome,
  options: CloudPushOptions,
  signal?: AbortSignal,
): Promise<CloudPushResult> {
  const request: ProgressionPushRequest = {
    options,
    snapshot: {
      dailyQuestDays: Object.values(merged.mergedDailyQuestHistory.days),
      lessonStars: Object.values(merged.mergedTrainingPathProgress.lessons),
      progress: merged.mergedProgress,
      // PGN records (including removals) belong to IndexedDB on this device.
      // Keep them in the merged local state, never in the database snapshot.
      weakQueue: merged.mergedWeakQueue.filter((row) => isUuid(row.positionId)),
    },
  };
  const payload = await apiJson<ProgressionPushResponse>(
    "/api/progression/snapshot",
    {
      fallbackMessage: "Could not save progression data.",
      json: request,
      method: "PUT",
      signal,
    },
  );
  if ("error" in payload) throw new Error(payload.error);
  return payload;
}
