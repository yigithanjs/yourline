"use client";

import {
  getDailyQuestSummary,
  previousDayKey,
  toLocalDayKey,
} from "@/lib/daily-quests";
import {
  readDailyQuestHistory,
  writeDailyQuestHistory,
  type DailyQuestHistory,
} from "@/lib/daily-quest-history-storage";
import { emitDashboardTrainingDataRefresh } from "@/lib/dashboard-data-events";
import {
  readTrainingSessionTotal,
  readTrainingSessions,
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";
import {
  readTrainingPathProgress,
  writeTrainingPathProgress,
  type TrainingPathLessonProgress,
  type TrainingPathProgress,
} from "@/lib/training-path-progress";
import { resolveTrainingPathCurrentPosition } from "@/lib/training-path-current-position";
import {
  readWeakPositionQueue,
  replaceWeakPositionQueue,
  type WeakPositionReview,
} from "@/lib/training-spaced-repetition";
import {
  type ApplyLocalOutcome,
  type LocalSnapshot,
  type MergeOutcome,
  type SyncDomain,
} from "@/lib/progression-cloud-sync-types";
import { normalizeWeakQueueItem } from "@/lib/progression-cloud-sync-utils";

function startOfLocalWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - start.getDay());
  return start;
}

function getSessionsThisWeekCount(
  sessions: TrainingSessionEntry[],
  now: number,
): number {
  if (!sessions.length) return 0;
  const threshold = startOfLocalWeek(new Date(now)).getTime();
  return sessions.filter((session) => session.createdAt >= threshold).length;
}

export function buildLocalSnapshot(now: number): LocalSnapshot {
  const sessions = readTrainingSessions();
  const localTotalSessions = Math.max(
    readTrainingSessionTotal(),
    sessions.length,
  );
  const dailyQuestHistory = readDailyQuestHistory();
  const trainingPathProgress = readTrainingPathProgress();
  const weakQueue = readWeakPositionQueue({ includeDeleted: true });
  const latestLessonUpdatedAt = Object.values(
    trainingPathProgress.lessons,
  ).reduce((maxUpdatedAt, entry) => Math.max(maxUpdatedAt, entry.updatedAt), 0);
  const currentPosition =
    resolveTrainingPathCurrentPosition(trainingPathProgress);

  const latestDailyQuestUpdatedAt = Object.values(
    dailyQuestHistory.days,
  ).reduce((maxUpdatedAt, entry) => Math.max(maxUpdatedAt, entry.updatedAt), 0);
  const latestSessionAt = sessions[0]?.createdAt ?? 0;
  const localUpdatedAt = Math.max(
    latestLessonUpdatedAt,
    latestDailyQuestUpdatedAt,
    latestSessionAt,
  );
  const dailyQuestSummary = getDailyQuestSummary({
    sessions,
    history: dailyQuestHistory,
    now,
  });
  const todayDayKey = toLocalDayKey(now);
  const streakAnchorDate =
    dailyQuestSummary.streakDays <= 0
      ? null
      : dailyQuestSummary.allCompletedToday
        ? todayDayKey
        : previousDayKey(todayDayKey);
  const sessionsWeekKey = toLocalDayKey(
    startOfLocalWeek(new Date(now)).getTime(),
  );

  return {
    sessions,
    trainingPathProgress,
    weakQueue,
    dailyQuestHistory,
    userProgress: {
      currentUnitId: currentPosition.currentUnitId,
      currentLessonId: currentPosition.currentLessonId,
      streakDays: dailyQuestSummary.streakDays,
      streakAnchorDate,
      totalSessions: localTotalSessions,
      sessionsThisWeek: getSessionsThisWeekCount(sessions, now),
      sessionsWeekKey,
      updatedAt: localUpdatedAt,
    },
  };
}

function areLessonProgressEntriesEquivalent(
  first: TrainingPathLessonProgress,
  second: TrainingPathLessonProgress,
): boolean {
  return (
    first.lessonId === second.lessonId &&
    first.attempts === second.attempts &&
    first.bestAccuracy === second.bestAccuracy &&
    first.lastAccuracy === second.lastAccuracy &&
    first.bestStars === second.bestStars &&
    first.updatedAt === second.updatedAt
  );
}

function areLessonProgressMapsEquivalent(
  first: TrainingPathProgress["lessons"],
  second: TrainingPathProgress["lessons"],
): boolean {
  const firstKeys = Object.keys(first).sort();
  const secondKeys = Object.keys(second).sort();
  if (firstKeys.length !== secondKeys.length) return false;
  for (let i = 0; i < firstKeys.length; i += 1) {
    const firstKey = firstKeys[i];
    const secondKey = secondKeys[i];
    if (firstKey !== secondKey) return false;
    const firstEntry = first[firstKey];
    const secondEntry = second[secondKey];
    if (!firstEntry || !secondEntry) return false;
    if (!areLessonProgressEntriesEquivalent(firstEntry, secondEntry))
      return false;
  }
  return true;
}

function areDailyQuestHistoriesEquivalent(
  first: DailyQuestHistory,
  second: DailyQuestHistory,
): boolean {
  const firstKeys = Object.keys(first.days).sort();
  const secondKeys = Object.keys(second.days).sort();
  if (firstKeys.length !== secondKeys.length) return false;
  for (let i = 0; i < firstKeys.length; i += 1) {
    const firstKey = firstKeys[i];
    const secondKey = secondKeys[i];
    if (firstKey !== secondKey) return false;
    const firstEntry = first.days[firstKey];
    const secondEntry = second.days[secondKey];
    if (!firstEntry || !secondEntry) return false;
    if (firstEntry.dayKey !== secondEntry.dayKey) return false;
    if (firstEntry.allCompleted !== secondEntry.allCompleted) return false;
    if (firstEntry.updatedAt !== secondEntry.updatedAt) return false;
    if (
      firstEntry.completedQuestIds.length !==
      secondEntry.completedQuestIds.length
    ) {
      return false;
    }
    for (let j = 0; j < firstEntry.completedQuestIds.length; j += 1) {
      if (
        firstEntry.completedQuestIds[j] !== secondEntry.completedQuestIds[j]
      ) {
        return false;
      }
    }
  }
  return true;
}

function isWeakQueueItemEquivalent(
  first: WeakPositionReview,
  second: WeakPositionReview,
): boolean {
  return (
    first.positionId === second.positionId &&
    first.nextReviewAt === second.nextReviewAt &&
    first.intervalDays === second.intervalDays &&
    first.easeFactor === second.easeFactor &&
    first.attempts === second.attempts &&
    first.lastAccuracy === second.lastAccuracy &&
    (first.fingerprintSlug ?? null) === (second.fingerprintSlug ?? null) &&
    (first.deletedAt ?? null) === (second.deletedAt ?? null) &&
    first.updatedAt === second.updatedAt
  );
}

function areWeakQueueCollectionsEquivalent(
  first: WeakPositionReview[],
  second: WeakPositionReview[],
): boolean {
  const normalizedFirst = [...first]
    .map(normalizeWeakQueueItem)
    .sort((a, b) => a.positionId.localeCompare(b.positionId));
  const normalizedSecond = [...second]
    .map(normalizeWeakQueueItem)
    .sort((a, b) => a.positionId.localeCompare(b.positionId));
  if (normalizedFirst.length !== normalizedSecond.length) return false;
  for (let i = 0; i < normalizedFirst.length; i += 1) {
    const left = normalizedFirst[i];
    const right = normalizedSecond[i];
    if (!left || !right) return false;
    if (!isWeakQueueItemEquivalent(left, right)) return false;
  }
  return true;
}

export function applyMergedStateToLocal(
  local: LocalSnapshot,
  merged: MergeOutcome,
): ApplyLocalOutcome {
  const changedDomains: SyncDomain[] = [];
  let changedRows = 0;

  if (
    !areLessonProgressMapsEquivalent(
      local.trainingPathProgress.lessons,
      merged.mergedTrainingPathProgress.lessons,
    )
  ) {
    writeTrainingPathProgress(merged.mergedTrainingPathProgress);
    changedDomains.push("user_lesson_stars");
    changedRows += Object.keys(
      merged.mergedTrainingPathProgress.lessons,
    ).length;
  }

  if (
    !areWeakQueueCollectionsEquivalent(local.weakQueue, merged.mergedWeakQueue)
  ) {
    replaceWeakPositionQueue(merged.mergedWeakQueue);
    changedDomains.push("user_weak_queue");
    changedRows += merged.mergedWeakQueue.length;
  }

  if (
    !areDailyQuestHistoriesEquivalent(
      local.dailyQuestHistory,
      merged.mergedDailyQuestHistory,
    )
  ) {
    writeDailyQuestHistory(merged.mergedDailyQuestHistory);
    changedDomains.push("user_daily_quest_days");
    changedRows += Object.keys(merged.mergedDailyQuestHistory.days).length;
  }

  if (changedDomains.length > 0) {
    emitDashboardTrainingDataRefresh();
  }

  return {
    changedDomains,
    changedRows,
  };
}
