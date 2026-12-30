"use client";

import { isUuid, shouldIncludeLocalRowByUpdatedAt, toDeltaSinceMs } from "@/lib/progression-cloud-sync-utils";
import { apiJson } from "@/lib/api/client";
import type {
  ProgressionPushRequest,
  ProgressionPushResponse,
  ProgressionSnapshotResponse,
} from "@/lib/api/contracts/progression";
import {
  SYNC_DOMAINS,
  SYNC_PUSH_DELTA_SKEW_MS,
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
  expectedOwner?: string,
): Promise<CloudFetchResult> {
  const payload = await apiJson<ProgressionSnapshotResponse>(
    buildSnapshotPath(options),
    {
      cache: "no-store",
      timeoutMs: 15000,
      headers: expectedOwner ? { "X-Progression-Owner": expectedOwner } : undefined,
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
  expectedOwner?: string,
): Promise<CloudPushResult> {
  const since = toDeltaSinceMs(options.sincePushAtByDomain.user_weak_queue, SYNC_PUSH_DELTA_SKEW_MS);
  // PGN reviews belong to this device. Send only pending cloud reviews,
  // keeping large queues within the snapshot endpoint's request limit.
  const domains = options.domains ?? [...SYNC_DOMAINS];
  const reviews = !domains.includes("user_weak_queue") ? [] : merged.mergedWeakQueue.filter((row) =>
    isUuid(row.positionId) && shouldIncludeLocalRowByUpdatedAt(row.updatedAt, since, options.forceFull),
  );
  const batchSize = 400;
  let successful = [...domains];
  const changed = new Set<CloudPushResult["changedDomains"][number]>();
  let affectedRows = 0;
  for (let offset = 0; offset === 0 || offset < reviews.length; offset += batchSize) {
    const request: ProgressionPushRequest = {
      options: offset ? { ...options, domains: ["user_weak_queue"] } : options,
      snapshot: {
        dailyQuestDays: offset ? [] : Object.values(merged.mergedDailyQuestHistory.days),
        lessonStars: offset ? [] : Object.values(merged.mergedTrainingPathProgress.lessons),
        progress: merged.mergedProgress,
        weakQueue: reviews.slice(offset, offset + batchSize),
      },
    };
    const payload = await apiJson<ProgressionPushResponse>(
      "/api/progression/snapshot",
      {
        headers: expectedOwner ? { "X-Progression-Owner": expectedOwner } : undefined,
        fallbackMessage: "Could not save progression data.",
        json: request,
        method: "PUT",
        timeoutMs: 15000,
        signal,
      },
    );
    if ("error" in payload) throw new Error(payload.error);
    successful = successful.filter((domain) =>
      (offset > 0 && domain !== "user_weak_queue") || payload.successfulDomains.includes(domain),
    );
    for (const domain of payload.changedDomains) changed.add(domain);
    affectedRows += payload.affectedRows;
  }
  return { affectedRows, changedDomains: [...changed], successfulDomains: successful };
}
