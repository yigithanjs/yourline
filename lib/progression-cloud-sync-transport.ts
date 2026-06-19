"use client";

import type { DailyQuestHistory } from "@/lib/daily-quest-history-storage";
import type { TrainingPathProgress } from "@/lib/training-path-progress";
import type { WeakPositionReview } from "@/lib/training-spaced-repetition";
import { createClient as createBrowserClient } from "@/lib/supabase/client";
import {
  SYNC_PUSH_DELTA_SKEW_MS,
  type CloudDailyQuestRow,
  type CloudFetchOptions,
  type CloudFetchResult,
  type CloudLessonStarRow,
  type CloudProgressRow,
  type CloudPushOptions,
  type CloudPushResult,
  type CloudSnapshot,
  type CloudWeakQueueRow,
  type LocalProgressRow,
  type MergeOutcome,
  type SyncDomain,
} from "@/lib/progression-cloud-sync-types";
import {
  isUuid,
  logProgressionSyncWarning,
  normalizeWeakQueueItem,
  shouldIncludeLocalRowByUpdatedAt,
  toDeltaSinceMs,
  toIsoTimestamp,
} from "@/lib/progression-cloud-sync-utils";

export async function fetchCloudSnapshot(
  userId: string,
  options?: CloudFetchOptions,
): Promise<CloudFetchResult> {
  const supabase = createBrowserClient();
  const sinceByDomain = options?.sinceByDomain ?? {
    user_progress: null,
    user_lesson_stars: null,
    user_weak_queue: null,
    user_daily_quest_days: null,
  };
  const snapshot: CloudSnapshot = {
    progress: null,
    lessonStars: [],
    weakQueue: [],
    dailyQuestDays: [],
  };
  const successfulDomains: SyncDomain[] = [];

  try {
    const baseQuery = supabase
      .from("user_progress")
      .select(
        "current_unit_id, current_lesson_id, streak_days, streak_anchor_date, total_sessions, sessions_this_week, sessions_week_key, updated_at",
      )
      .eq("user_id", userId);
    const sinceIso = sinceByDomain.user_progress;
    const query = sinceIso ? baseQuery.gte("updated_at", sinceIso) : baseQuery;
    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    snapshot.progress = (data ?? null) as CloudProgressRow;
    successfulDomains.push("user_progress");
  } catch (error) {
    logProgressionSyncWarning("failed to pull user_progress", error);
  }

  try {
    const baseQuery = supabase
      .from("user_lesson_stars")
      .select(
        "lesson_id, best_stars, best_accuracy, attempts, last_accuracy, updated_at",
      )
      .eq("user_id", userId);
    const sinceIso = sinceByDomain.user_lesson_stars;
    const query = sinceIso ? baseQuery.gte("updated_at", sinceIso) : baseQuery;
    const { data, error } = await query;
    if (error) throw error;
    snapshot.lessonStars = (data ?? []) as CloudLessonStarRow[];
    successfulDomains.push("user_lesson_stars");
  } catch (error) {
    logProgressionSyncWarning("failed to pull user_lesson_stars", error);
  }

  try {
    const baseQuery = supabase
      .from("user_weak_queue")
      .select(
        "position_id, next_review_at, interval_days, ease_factor, attempts, last_accuracy, fingerprint_slug, deleted_at, updated_at",
      )
      .eq("user_id", userId);
    const sinceIso = sinceByDomain.user_weak_queue;
    const query = sinceIso ? baseQuery.gte("updated_at", sinceIso) : baseQuery;
    const { data, error } = await query;
    if (error) throw error;
    snapshot.weakQueue = (data ?? []) as CloudWeakQueueRow[];
    successfulDomains.push("user_weak_queue");
  } catch (error) {
    logProgressionSyncWarning("failed to pull user_weak_queue", error);
  }

  try {
    const baseQuery = supabase
      .from("user_daily_quest_days")
      .select("day_key, completed_quest_ids, all_completed, updated_at")
      .eq("user_id", userId);
    const sinceIso = sinceByDomain.user_daily_quest_days;
    const query = sinceIso ? baseQuery.gte("updated_at", sinceIso) : baseQuery;
    const { data, error } = await query;
    if (error) throw error;
    snapshot.dailyQuestDays = (data ?? []) as CloudDailyQuestRow[];
    successfulDomains.push("user_daily_quest_days");
  } catch (error) {
    logProgressionSyncWarning("failed to pull user_daily_quest_days", error);
  }

  return {
    snapshot,
    successfulDomains: [...new Set(successfulDomains)],
  };
}

async function upsertCloudProgressRow(
  userId: string,
  row: LocalProgressRow,
  options: CloudPushOptions,
): Promise<number> {
  const sincePushAt = toDeltaSinceMs(
    options.sincePushAtByDomain.user_progress,
    SYNC_PUSH_DELTA_SKEW_MS,
  );
  if (
    !shouldIncludeLocalRowByUpdatedAt(
      row.updatedAt,
      sincePushAt,
      options.forceFull,
    )
  ) {
    return 0;
  }
  const supabase = createBrowserClient();
  const { error } = await supabase.from("user_progress").upsert(
    {
      user_id: userId,
      current_unit_id: row.currentUnitId,
      current_lesson_id: row.currentLessonId,
      streak_days: row.streakDays,
      streak_anchor_date: row.streakAnchorDate,
      total_sessions: row.totalSessions,
      sessions_this_week: row.sessionsThisWeek,
      sessions_week_key: row.sessionsWeekKey,
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
  return 1;
}

async function upsertCloudLessonRows(
  userId: string,
  progress: TrainingPathProgress,
  options: CloudPushOptions,
): Promise<number> {
  const sincePushAt = toDeltaSinceMs(
    options.sincePushAtByDomain.user_lesson_stars,
    SYNC_PUSH_DELTA_SKEW_MS,
  );
  const rows = Object.values(progress.lessons)
    .filter((entry) =>
      shouldIncludeLocalRowByUpdatedAt(
        entry.updatedAt,
        sincePushAt,
        options.forceFull,
      ),
    )
    .map((entry) => ({
      user_id: userId,
      lesson_id: entry.lessonId,
      best_stars: entry.bestStars,
      best_accuracy: entry.bestAccuracy,
      attempts: entry.attempts,
      last_accuracy: entry.lastAccuracy,
      updated_at: toIsoTimestamp(entry.updatedAt),
    }));
  if (!rows.length) return 0;
  const supabase = createBrowserClient();
  const { error } = await supabase
    .from("user_lesson_stars")
    .upsert(rows, { onConflict: "user_id,lesson_id" });
  if (error) throw error;
  return rows.length;
}

async function upsertCloudWeakQueueRows(
  userId: string,
  queue: WeakPositionReview[],
  options: CloudPushOptions,
): Promise<number> {
  const sincePushAt = toDeltaSinceMs(
    options.sincePushAtByDomain.user_weak_queue,
    SYNC_PUSH_DELTA_SKEW_MS,
  );
  const rows = queue
    .map(normalizeWeakQueueItem)
    .filter((item) =>
      shouldIncludeLocalRowByUpdatedAt(
        item.updatedAt,
        sincePushAt,
        options.forceFull,
      ),
    )
    .filter((item) => isUuid(item.positionId))
    .map((item) => ({
      user_id: userId,
      position_id: item.positionId,
      next_review_at: toIsoTimestamp(item.nextReviewAt),
      interval_days: item.intervalDays,
      ease_factor: item.easeFactor,
      attempts: item.attempts,
      last_accuracy: item.lastAccuracy,
      fingerprint_slug: item.fingerprintSlug ?? null,
      deleted_at: item.deletedAt ? toIsoTimestamp(item.deletedAt) : null,
      updated_at: toIsoTimestamp(item.updatedAt),
    }));
  if (!rows.length) return 0;

  const supabase = createBrowserClient();
  const { error } = await supabase
    .from("user_weak_queue")
    .upsert(rows, { onConflict: "user_id,position_id" });
  if (error) throw error;
  return rows.length;
}

async function upsertCloudDailyQuestRows(
  userId: string,
  history: DailyQuestHistory,
  options: CloudPushOptions,
): Promise<number> {
  const sincePushAt = toDeltaSinceMs(
    options.sincePushAtByDomain.user_daily_quest_days,
    SYNC_PUSH_DELTA_SKEW_MS,
  );
  const rows = Object.values(history.days)
    .filter((entry) =>
      shouldIncludeLocalRowByUpdatedAt(
        entry.updatedAt,
        sincePushAt,
        options.forceFull,
      ),
    )
    .map((entry) => ({
      user_id: userId,
      day_key: entry.dayKey,
      completed_quest_ids: entry.completedQuestIds,
      all_completed: entry.allCompleted,
      updated_at: toIsoTimestamp(entry.updatedAt),
    }));
  if (!rows.length) return 0;

  const supabase = createBrowserClient();
  const { error } = await supabase
    .from("user_daily_quest_days")
    .upsert(rows, { onConflict: "user_id,day_key" });
  if (error) throw error;
  return rows.length;
}

export async function pushMergedSnapshotToCloud(
  userId: string,
  merged: MergeOutcome,
  options: CloudPushOptions,
): Promise<CloudPushResult> {
  const changedDomains: SyncDomain[] = [];
  const successfulDomains: SyncDomain[] = [];
  let affectedRows = 0;

  try {
    const rows = await upsertCloudProgressRow(
      userId,
      merged.mergedProgress,
      options,
    );
    successfulDomains.push("user_progress");
    if (rows > 0) {
      changedDomains.push("user_progress");
      affectedRows += rows;
    }
  } catch (error) {
    logProgressionSyncWarning("failed to push user_progress", error);
  }

  try {
    const rows = await upsertCloudLessonRows(
      userId,
      merged.mergedTrainingPathProgress,
      options,
    );
    successfulDomains.push("user_lesson_stars");
    if (rows > 0) {
      changedDomains.push("user_lesson_stars");
      affectedRows += rows;
    }
  } catch (error) {
    logProgressionSyncWarning("failed to push user_lesson_stars", error);
  }

  try {
    const rows = await upsertCloudWeakQueueRows(
      userId,
      merged.mergedWeakQueue,
      options,
    );
    successfulDomains.push("user_weak_queue");
    if (rows > 0) {
      changedDomains.push("user_weak_queue");
      affectedRows += rows;
    }
  } catch (error) {
    logProgressionSyncWarning("failed to push user_weak_queue", error);
  }

  try {
    const rows = await upsertCloudDailyQuestRows(
      userId,
      merged.mergedDailyQuestHistory,
      options,
    );
    successfulDomains.push("user_daily_quest_days");
    if (rows > 0) {
      changedDomains.push("user_daily_quest_days");
      affectedRows += rows;
    }
  } catch (error) {
    logProgressionSyncWarning("failed to push user_daily_quest_days", error);
  }

  return {
    changedDomains: [...new Set(changedDomains)],
    successfulDomains: [...new Set(successfulDomains)],
    affectedRows,
  };
}
