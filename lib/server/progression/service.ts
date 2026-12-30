import "server-only";

import type {
  ProgressionPushRequest,
  ProgressionSnapshotQuery,
} from "@/lib/api/contracts/progression";
import {
  SYNC_DOMAINS,
  SYNC_PUSH_DELTA_SKEW_MS,
  type CloudFetchResult,
  type CloudPushResult,
  type CloudSnapshot,
  type SyncDomain,
} from "@/lib/progression-cloud-sync-types";
import {
  isUuid,
  normalizeWeakQueueItem,
  shouldIncludeLocalRowByUpdatedAt,
  toDeltaSinceMs,
} from "@/lib/progression-cloud-sync-utils";
import { logServerError } from "@/lib/server/logging";
import type { ProgressionRepository } from "@/lib/server/progression/repository";

const EMPTY_SNAPSHOT: CloudSnapshot = {
  progress: null,
  lessonStars: [],
  weakQueue: [],
  dailyQuestDays: [],
};

function uniqueDomains(domains: SyncDomain[]): SyncDomain[] {
  return SYNC_DOMAINS.filter((domain) => domains.includes(domain));
}

export async function loadProgressionSnapshot(
  repository: ProgressionRepository,
  userId: string,
  query: ProgressionSnapshotQuery,
): Promise<CloudFetchResult> {
  const snapshot: CloudSnapshot = { ...EMPTY_SNAPSHOT };
  const successfulDomains: SyncDomain[] = [];

  try {
    snapshot.progress = await repository.loadProgress(
      userId,
      query.sinceByDomain.user_progress,
    );
    successfulDomains.push("user_progress");
  } catch (error) {
    logServerError("progression.pull.user_progress", error, { userId });
  }

  try {
    snapshot.lessonStars = await repository.loadLessonStars(
      userId,
      query.sinceByDomain.user_lesson_stars,
    );
    successfulDomains.push("user_lesson_stars");
  } catch (error) {
    logServerError("progression.pull.user_lesson_stars", error, { userId });
  }

  try {
    snapshot.weakQueue = await repository.loadWeakQueue(
      userId,
      query.sinceByDomain.user_weak_queue,
    );
    successfulDomains.push("user_weak_queue");
  } catch (error) {
    logServerError("progression.pull.user_weak_queue", error, { userId });
  }

  try {
    snapshot.dailyQuestDays = await repository.loadDailyQuestDays(
      userId,
      query.sinceByDomain.user_daily_quest_days,
    );
    successfulDomains.push("user_daily_quest_days");
  } catch (error) {
    logServerError("progression.pull.user_daily_quest_days", error, { userId });
  }

  return { snapshot, successfulDomains: uniqueDomains(successfulDomains) };
}

export async function pushProgressionSnapshot(
  repository: ProgressionRepository,
  userId: string,
  request: ProgressionPushRequest,
): Promise<CloudPushResult> {
  const { options, snapshot } = request;
  const successfulDomains: SyncDomain[] = [];
  const changedDomains: SyncDomain[] = [];
  let affectedRows = 0;

  async function recordDomain(
    domain: SyncDomain,
    operation: () => Promise<number>,
  ): Promise<void> {
    try {
      if (options.domains && !options.domains.includes(domain)) return;
      const changedRows = await operation();
      successfulDomains.push(domain);
      if (changedRows > 0) {
        changedDomains.push(domain);
        affectedRows += changedRows;
      }
    } catch (error) {
      logServerError(`progression.push.${domain}`, error, { userId });
    }
  }

  await recordDomain("user_progress", async () => {
    const since = toDeltaSinceMs(
      options.sincePushAtByDomain.user_progress,
      SYNC_PUSH_DELTA_SKEW_MS,
    );
    return shouldIncludeLocalRowByUpdatedAt(
      snapshot.progress.updatedAt,
      since,
      options.forceFull,
    )
      ? repository.upsertProgress(userId, snapshot.progress)
      : 0;
  });

  await recordDomain("user_lesson_stars", () => {
    const since = toDeltaSinceMs(
      options.sincePushAtByDomain.user_lesson_stars,
      SYNC_PUSH_DELTA_SKEW_MS,
    );
    const rows = snapshot.lessonStars.filter((entry) =>
      shouldIncludeLocalRowByUpdatedAt(entry.updatedAt, since, options.forceFull),
    );
    return repository.upsertLessonStars(userId, rows);
  });

  await recordDomain("user_weak_queue", () => {
    const since = toDeltaSinceMs(
      options.sincePushAtByDomain.user_weak_queue,
      SYNC_PUSH_DELTA_SKEW_MS,
    );
    const rows = snapshot.weakQueue
      .map(normalizeWeakQueueItem)
      .filter((entry) =>
        shouldIncludeLocalRowByUpdatedAt(entry.updatedAt, since, options.forceFull),
      )
      .filter((entry) => isUuid(entry.positionId));
    return repository.upsertWeakQueue(userId, rows);
  });

  await recordDomain("user_daily_quest_days", () => {
    const since = toDeltaSinceMs(
      options.sincePushAtByDomain.user_daily_quest_days,
      SYNC_PUSH_DELTA_SKEW_MS,
    );
    const rows = snapshot.dailyQuestDays.filter((entry) =>
      shouldIncludeLocalRowByUpdatedAt(entry.updatedAt, since, options.forceFull),
    );
    return repository.upsertDailyQuestDays(userId, rows);
  });

  return {
    affectedRows,
    changedDomains: uniqueDomains(changedDomains),
    successfulDomains: uniqueDomains(successfulDomains),
  };
}
