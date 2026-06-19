"use client";

import {
  DAILY_QUEST_IDS,
  LEGACY_DAILY_QUEST_ID_ALIASES,
  toLocalDayKey,
} from "@/lib/daily-quests";
import type {
  DailyQuestDayEntry,
  DailyQuestHistory,
} from "@/lib/daily-quest-history-storage";
import type {
  TrainingPathLessonProgress,
  TrainingPathProgress,
} from "@/lib/training-path-progress";
import type { WeakPositionReview } from "@/lib/training-spaced-repetition";
import {
  type CloudDailyQuestRow,
  type CloudLessonStarRow,
  type CloudProgressRow,
  type CloudSnapshot,
  type CloudWeakQueueRow,
  type LocalProgressRow,
  type LocalSnapshot,
  type MergeDiagnostics,
  type MergeOutcome,
} from "@/lib/progression-cloud-sync-types";
import {
  normalizeString,
  normalizeWeakQueueItem,
  toBoundedAccuracy,
  toBoundedStars,
  toDayKeyTimestamp,
  toNonNegativeInt,
  toTimestampMs,
} from "@/lib/progression-cloud-sync-utils";

function normalizeCompletedQuestIds(
  value: unknown,
): DailyQuestDayEntry["completedQuestIds"] {
  if (!Array.isArray(value)) return [];
  const source = new Set<(typeof DAILY_QUEST_IDS)[number]>();
  for (const questId of value) {
    if (typeof questId !== "string") continue;
    if (DAILY_QUEST_IDS.includes(questId as (typeof DAILY_QUEST_IDS)[number])) {
      source.add(questId as (typeof DAILY_QUEST_IDS)[number]);
      continue;
    }
    const normalizedQuestId = LEGACY_DAILY_QUEST_ID_ALIASES[questId];
    if (normalizedQuestId) source.add(normalizedQuestId);
  }
  return DAILY_QUEST_IDS.filter((questId) => source.has(questId));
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

function areUserProgressRowsEquivalent(
  first: LocalProgressRow,
  second: LocalProgressRow,
): boolean {
  return (
    first.currentUnitId === second.currentUnitId &&
    first.currentLessonId === second.currentLessonId &&
    first.streakDays === second.streakDays &&
    first.streakAnchorDate === second.streakAnchorDate &&
    first.totalSessions === second.totalSessions &&
    first.sessionsThisWeek === second.sessionsThisWeek &&
    first.sessionsWeekKey === second.sessionsWeekKey &&
    first.updatedAt === second.updatedAt
  );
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

function parseCloudProgressRow(row: CloudProgressRow): LocalProgressRow | null {
  if (!row) return null;
  return {
    currentUnitId: normalizeString(row.current_unit_id),
    currentLessonId: normalizeString(row.current_lesson_id),
    streakDays: toNonNegativeInt(row.streak_days),
    streakAnchorDate: normalizeString(row.streak_anchor_date),
    totalSessions: toNonNegativeInt(row.total_sessions),
    sessionsThisWeek: toNonNegativeInt(row.sessions_this_week),
    sessionsWeekKey:
      normalizeString(row.sessions_week_key) ?? toLocalDayKey(Date.now()),
    updatedAt: toTimestampMs(row.updated_at),
  };
}

function parseCloudLessonStarRow(
  row: CloudLessonStarRow,
): TrainingPathLessonProgress {
  const lessonId = row.lesson_id.trim();
  return {
    lessonId,
    attempts: toNonNegativeInt(row.attempts),
    bestAccuracy: toBoundedAccuracy(row.best_accuracy),
    lastAccuracy: toBoundedAccuracy(row.last_accuracy),
    bestStars: toBoundedStars(row.best_stars),
    updatedAt: toTimestampMs(row.updated_at),
  };
}

function parseCloudWeakQueueRow(row: CloudWeakQueueRow): WeakPositionReview {
  return {
    positionId: row.position_id.trim(),
    nextReviewAt: Math.max(0, toTimestampMs(row.next_review_at)),
    intervalDays: Number.isFinite(Number(row.interval_days))
      ? Math.max(0, Number(row.interval_days))
      : 0.5,
    easeFactor: Number.isFinite(Number(row.ease_factor))
      ? Math.max(1, Math.min(3, Number(row.ease_factor)))
      : 1.7,
    attempts: toNonNegativeInt(row.attempts),
    lastAccuracy: toBoundedAccuracy(row.last_accuracy),
    fingerprintSlug: normalizeString(row.fingerprint_slug),
    deletedAt: toTimestampMs(row.deleted_at) || null,
    updatedAt: toTimestampMs(row.updated_at),
  };
}

function parseCloudDailyQuestRow(row: CloudDailyQuestRow): DailyQuestDayEntry {
  const dayKey = row.day_key;
  const completedQuestIds = normalizeCompletedQuestIds(row.completed_quest_ids);
  const allCompleted =
    Boolean(row.all_completed) ||
    DAILY_QUEST_IDS.every((questId) => completedQuestIds.includes(questId));
  return {
    dayKey,
    completedQuestIds,
    allCompleted,
    updatedAt: toTimestampMs(row.updated_at),
  };
}

export function mergeUserProgressRows(
  localRow: LocalProgressRow,
  cloudRow: CloudProgressRow,
): { merged: LocalProgressRow; hadConflict: boolean } {
  const parsedCloud = parseCloudProgressRow(cloudRow);
  if (!parsedCloud) {
    return { merged: localRow, hadConflict: false };
  }

  let sessionsWeekKey = localRow.sessionsWeekKey;
  let sessionsThisWeek = localRow.sessionsThisWeek;
  if (localRow.sessionsWeekKey === parsedCloud.sessionsWeekKey) {
    sessionsThisWeek = Math.max(
      localRow.sessionsThisWeek,
      parsedCloud.sessionsThisWeek,
    );
  } else {
    const localWeek = toDayKeyTimestamp(localRow.sessionsWeekKey);
    const cloudWeek = toDayKeyTimestamp(parsedCloud.sessionsWeekKey);
    if (cloudWeek > localWeek) {
      sessionsWeekKey = parsedCloud.sessionsWeekKey;
      sessionsThisWeek = parsedCloud.sessionsThisWeek;
    }
  }

  const preferLocal = localRow.updatedAt >= parsedCloud.updatedAt;
  const merged: LocalProgressRow = {
    currentUnitId: preferLocal
      ? localRow.currentUnitId
      : parsedCloud.currentUnitId,
    currentLessonId: preferLocal
      ? localRow.currentLessonId
      : parsedCloud.currentLessonId,
    streakDays: preferLocal ? localRow.streakDays : parsedCloud.streakDays,
    streakAnchorDate: preferLocal
      ? localRow.streakAnchorDate
      : parsedCloud.streakAnchorDate,
    totalSessions: Math.max(localRow.totalSessions, parsedCloud.totalSessions),
    sessionsThisWeek,
    sessionsWeekKey,
    updatedAt: Math.max(localRow.updatedAt, parsedCloud.updatedAt),
  };

  const hadConflict = !areUserProgressRowsEquivalent(localRow, parsedCloud);
  return {
    merged,
    hadConflict,
  };
}

function mergeLessonStarRows(
  localProgress: TrainingPathProgress,
  cloudRows: CloudLessonStarRow[],
): { merged: TrainingPathProgress; conflictRows: number } {
  const cloudByLessonId = new Map<string, TrainingPathLessonProgress>();
  for (const row of cloudRows) {
    const lessonId = row.lesson_id.trim();
    if (!lessonId) continue;
    cloudByLessonId.set(lessonId, parseCloudLessonStarRow(row));
  }

  const allLessonIds = new Set<string>([
    ...Object.keys(localProgress.lessons),
    ...cloudByLessonId.keys(),
  ]);

  let conflictRows = 0;
  const mergedLessons: TrainingPathProgress["lessons"] = {};

  for (const lessonId of allLessonIds) {
    const localEntry = localProgress.lessons[lessonId];
    const cloudEntry = cloudByLessonId.get(lessonId);

    if (
      localEntry &&
      cloudEntry &&
      !areLessonProgressEntriesEquivalent(localEntry, cloudEntry)
    ) {
      conflictRows += 1;
    }

    if (!localEntry && cloudEntry) {
      mergedLessons[lessonId] = cloudEntry;
      continue;
    }
    if (localEntry && !cloudEntry) {
      mergedLessons[lessonId] = localEntry;
      continue;
    }
    if (!localEntry || !cloudEntry) continue;

    const preferLocal = localEntry.updatedAt >= cloudEntry.updatedAt;
    mergedLessons[lessonId] = {
      lessonId,
      attempts: Math.max(localEntry.attempts, cloudEntry.attempts),
      bestAccuracy: Math.max(localEntry.bestAccuracy, cloudEntry.bestAccuracy),
      lastAccuracy: preferLocal
        ? localEntry.lastAccuracy
        : cloudEntry.lastAccuracy,
      bestStars: Math.max(localEntry.bestStars, cloudEntry.bestStars) as
        | 0
        | 1
        | 2
        | 3,
      updatedAt: Math.max(localEntry.updatedAt, cloudEntry.updatedAt),
    };
  }

  return {
    merged: { lessons: mergedLessons },
    conflictRows,
  };
}

export function mergeWeakQueueItems(
  localItems: WeakPositionReview[],
  cloudRows: CloudWeakQueueRow[],
): { merged: WeakPositionReview[]; conflictRows: number } {
  const localByPositionId = new Map<string, WeakPositionReview>();
  for (const item of localItems) {
    const normalized = normalizeWeakQueueItem(item);
    if (!normalized.positionId) continue;
    const existing = localByPositionId.get(normalized.positionId);
    if (!existing || normalized.updatedAt >= existing.updatedAt) {
      localByPositionId.set(normalized.positionId, normalized);
    }
  }

  const cloudByPositionId = new Map<string, WeakPositionReview>();
  for (const row of cloudRows) {
    const parsed = parseCloudWeakQueueRow(row);
    if (!parsed.positionId) continue;
    const existing = cloudByPositionId.get(parsed.positionId);
    if (!existing || parsed.updatedAt >= existing.updatedAt) {
      cloudByPositionId.set(parsed.positionId, parsed);
    }
  }

  const allPositionIds = new Set<string>([
    ...localByPositionId.keys(),
    ...cloudByPositionId.keys(),
  ]);

  const merged: WeakPositionReview[] = [];
  let conflictRows = 0;

  for (const positionId of allPositionIds) {
    const localItem = localByPositionId.get(positionId);
    const cloudItem = cloudByPositionId.get(positionId);
    if (localItem && cloudItem) {
      if (!isWeakQueueItemEquivalent(localItem, cloudItem)) {
        conflictRows += 1;
      }
      merged.push(
        localItem.updatedAt >= cloudItem.updatedAt ? localItem : cloudItem,
      );
      continue;
    }
    if (localItem) {
      merged.push(localItem);
      continue;
    }
    if (cloudItem) {
      merged.push(cloudItem);
    }
  }

  return {
    merged,
    conflictRows,
  };
}

export function mergeDailyQuestEntries(
  localHistory: DailyQuestHistory,
  cloudRows: CloudDailyQuestRow[],
): { merged: DailyQuestHistory; conflictRows: number } {
  const cloudByDayKey = new Map<string, DailyQuestDayEntry>();
  for (const row of cloudRows) {
    const dayKey = row.day_key?.trim();
    if (!dayKey) continue;
    cloudByDayKey.set(dayKey, parseCloudDailyQuestRow(row));
  }

  const allDayKeys = new Set<string>([
    ...Object.keys(localHistory.days),
    ...cloudByDayKey.keys(),
  ]);

  let conflictRows = 0;
  const mergedDays: DailyQuestHistory["days"] = {};

  for (const dayKey of allDayKeys) {
    const localEntry = localHistory.days[dayKey];
    const cloudEntry = cloudByDayKey.get(dayKey);
    if (!localEntry && cloudEntry) {
      mergedDays[dayKey] = cloudEntry;
      continue;
    }
    if (localEntry && !cloudEntry) {
      mergedDays[dayKey] = localEntry;
      continue;
    }
    if (!localEntry || !cloudEntry) continue;

    const sameIds =
      localEntry.completedQuestIds.length ===
        cloudEntry.completedQuestIds.length &&
      localEntry.completedQuestIds.every(
        (questId, index) => questId === cloudEntry.completedQuestIds[index],
      );
    if (
      !sameIds ||
      localEntry.allCompleted !== cloudEntry.allCompleted ||
      localEntry.updatedAt !== cloudEntry.updatedAt
    ) {
      conflictRows += 1;
    }

    const mergedIds = DAILY_QUEST_IDS.filter(
      (questId) =>
        localEntry.completedQuestIds.includes(questId) ||
        cloudEntry.completedQuestIds.includes(questId),
    );
    const allCompleted =
      localEntry.allCompleted ||
      cloudEntry.allCompleted ||
      DAILY_QUEST_IDS.every((questId) => mergedIds.includes(questId));
    mergedDays[dayKey] = {
      dayKey,
      completedQuestIds: mergedIds,
      allCompleted,
      updatedAt: Math.max(localEntry.updatedAt, cloudEntry.updatedAt),
    };
  }

  return {
    merged: { days: mergedDays },
    conflictRows,
  };
}

export function mergeSnapshots(
  local: LocalSnapshot,
  cloud: CloudSnapshot,
): MergeOutcome {
  const diagnostics: MergeDiagnostics = {
    conflictDomains: [],
    conflictRows: 0,
  };

  const userProgressMerge = mergeUserProgressRows(
    local.userProgress,
    cloud.progress,
  );
  if (userProgressMerge.hadConflict) {
    diagnostics.conflictDomains.push("user_progress");
    diagnostics.conflictRows += 1;
  }

  const lessonMerge = mergeLessonStarRows(
    local.trainingPathProgress,
    cloud.lessonStars,
  );
  if (lessonMerge.conflictRows > 0) {
    diagnostics.conflictDomains.push("user_lesson_stars");
    diagnostics.conflictRows += lessonMerge.conflictRows;
  }

  const weakQueueMerge = mergeWeakQueueItems(local.weakQueue, cloud.weakQueue);
  if (weakQueueMerge.conflictRows > 0) {
    diagnostics.conflictDomains.push("user_weak_queue");
    diagnostics.conflictRows += weakQueueMerge.conflictRows;
  }

  const dailyQuestMerge = mergeDailyQuestEntries(
    local.dailyQuestHistory,
    cloud.dailyQuestDays,
  );
  if (dailyQuestMerge.conflictRows > 0) {
    diagnostics.conflictDomains.push("user_daily_quest_days");
    diagnostics.conflictRows += dailyQuestMerge.conflictRows;
  }

  return {
    mergedProgress: userProgressMerge.merged,
    mergedTrainingPathProgress: lessonMerge.merged,
    mergedWeakQueue: weakQueueMerge.merged,
    mergedDailyQuestHistory: dailyQuestMerge.merged,
    diagnostics: {
      conflictDomains: [...new Set(diagnostics.conflictDomains)],
      conflictRows: diagnostics.conflictRows,
    },
  };
}
