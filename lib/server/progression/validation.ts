import "server-only";

import type {
  ProgressionPushRequest,
  ProgressionSnapshotQuery,
} from "@/lib/api/contracts/progression";
import { DAILY_QUEST_IDS, type DailyQuestId } from "@/lib/daily-quests";
import {
  SYNC_DOMAINS,
  type DomainSyncCursors,
  type LocalProgressRow,
  type SyncDomain,
} from "@/lib/progression-cloud-sync-types";
import { isUuid } from "@/lib/progression-cloud-sync-utils";
import type { TrainingPathLessonProgress } from "@/lib/training-path-progress";
import type { WeakPositionReview } from "@/lib/training-spaced-repetition";

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAILY_QUEST_ID_SET = new Set<string>(DAILY_QUEST_IDS);
const MAX_LESSON_ROWS = 1_000;
const MAX_WEAK_QUEUE_ROWS = 3_000;
const MAX_DAILY_QUEST_ROWS = 400;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function isBoundedString(value: unknown, maxLength = 100): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maxLength;
}

function isNullableBoundedString(value: unknown, maxLength = 100): value is string | null {
  return value === null || isBoundedString(value, maxLength);
}

function isTimestamp(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function parseSince(value: string | null): string | null | undefined {
  if (value === null || value === "") return null;
  if (value.length > 40 || !Number.isFinite(Date.parse(value))) return undefined;
  return new Date(value).toISOString();
}

export function parseProgressionSnapshotQuery(url: URL): ProgressionSnapshotQuery | null {
  const sinceByDomain = {} as Record<SyncDomain, string | null>;
  for (const domain of SYNC_DOMAINS) {
    const parsed = parseSince(url.searchParams.get(domain));
    if (parsed === undefined) return null;
    sinceByDomain[domain] = parsed;
  }
  return { sinceByDomain };
}

function parseDomainCursors(value: unknown): DomainSyncCursors | null {
  if (!isRecord(value)) return null;
  const cursors = {} as DomainSyncCursors;
  for (const domain of SYNC_DOMAINS) {
    const cursor = value[domain];
    if (cursor !== null && !isTimestamp(cursor)) return null;
    cursors[domain] = cursor;
  }
  return cursors;
}

function parseProgress(value: unknown): LocalProgressRow | null {
  if (!isRecord(value)) return null;
  if (!isNullableBoundedString(value.currentUnitId)) return null;
  if (!isNullableBoundedString(value.currentLessonId)) return null;
  if (!isNonNegativeInteger(value.streakDays)) return null;
  if (!isNullableBoundedString(value.streakAnchorDate, 10)) return null;
  if (!isNonNegativeInteger(value.totalSessions)) return null;
  if (!isNonNegativeInteger(value.sessionsThisWeek)) return null;
  if (!isBoundedString(value.sessionsWeekKey, 10)) return null;
  if (!isNonNegativeInteger(value.updatedAt)) return null;
  return {
    currentUnitId: value.currentUnitId,
    currentLessonId: value.currentLessonId,
    streakDays: value.streakDays,
    streakAnchorDate: value.streakAnchorDate,
    totalSessions: value.totalSessions,
    sessionsThisWeek: value.sessionsThisWeek,
    sessionsWeekKey: value.sessionsWeekKey,
    updatedAt: value.updatedAt,
  };
}

function parseLessonStars(value: unknown): TrainingPathLessonProgress[] | null {
  if (!Array.isArray(value) || value.length > MAX_LESSON_ROWS) return null;
  const rows: TrainingPathLessonProgress[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return null;
    if (!isBoundedString(entry.lessonId)) return null;
    if (!isNonNegativeInteger(entry.attempts)) return null;
    if (!isFiniteNumber(entry.bestAccuracy) || entry.bestAccuracy < 0 || entry.bestAccuracy > 100) return null;
    if (!isFiniteNumber(entry.lastAccuracy) || entry.lastAccuracy < 0 || entry.lastAccuracy > 100) return null;
    if (entry.bestStars !== 0 && entry.bestStars !== 1 && entry.bestStars !== 2 && entry.bestStars !== 3) return null;
    if (!isTimestamp(entry.updatedAt)) return null;
    rows.push({
      attempts: entry.attempts,
      bestAccuracy: entry.bestAccuracy,
      bestStars: entry.bestStars,
      lastAccuracy: entry.lastAccuracy,
      lessonId: entry.lessonId,
      updatedAt: entry.updatedAt,
    });
  }
  return rows;
}

function parseWeakQueue(value: unknown): WeakPositionReview[] | null {
  if (!Array.isArray(value) || value.length > MAX_WEAK_QUEUE_ROWS) return null;
  const rows: WeakPositionReview[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || !isBoundedString(entry.positionId, 64) || !isUuid(entry.positionId)) return null;
    if (!isTimestamp(entry.nextReviewAt) || !isFiniteNumber(entry.intervalDays) || entry.intervalDays < 0) return null;
    if (!isFiniteNumber(entry.easeFactor) || entry.easeFactor < 0) return null;
    if (!isNonNegativeInteger(entry.attempts)) return null;
    if (!isFiniteNumber(entry.lastAccuracy) || entry.lastAccuracy < 0 || entry.lastAccuracy > 100) return null;
    if (!isTimestamp(entry.updatedAt)) return null;
    if (entry.deletedAt !== null && entry.deletedAt !== undefined && !isTimestamp(entry.deletedAt)) return null;
    if (entry.fingerprintSlug !== null && entry.fingerprintSlug !== undefined && !isBoundedString(entry.fingerprintSlug, 200)) return null;
    rows.push({
      attempts: entry.attempts,
      deletedAt: (entry.deletedAt as number | null | undefined) ?? null,
      easeFactor: entry.easeFactor,
      fingerprintSlug: (entry.fingerprintSlug as string | null | undefined) ?? null,
      intervalDays: entry.intervalDays,
      lastAccuracy: entry.lastAccuracy,
      nextReviewAt: entry.nextReviewAt,
      positionId: entry.positionId,
      updatedAt: entry.updatedAt,
    });
  }
  return rows;
}

function parseDailyQuestDays(value: unknown): ProgressionPushRequest["snapshot"]["dailyQuestDays"] | null {
  if (!Array.isArray(value) || value.length > MAX_DAILY_QUEST_ROWS) return null;
  const rows: ProgressionPushRequest["snapshot"]["dailyQuestDays"] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.dayKey !== "string" || !DAY_KEY_PATTERN.test(entry.dayKey)) return null;
    if (!Array.isArray(entry.completedQuestIds) || entry.completedQuestIds.length > DAILY_QUEST_IDS.length) return null;
    if (!entry.completedQuestIds.every((id) => typeof id === "string" && DAILY_QUEST_ID_SET.has(id))) return null;
    if (typeof entry.allCompleted !== "boolean" || !isTimestamp(entry.updatedAt)) return null;
    rows.push({
      allCompleted: entry.allCompleted,
      completedQuestIds: [...new Set(entry.completedQuestIds)] as DailyQuestId[],
      dayKey: entry.dayKey,
      updatedAt: entry.updatedAt,
    });
  }
  return rows;
}

export function parseProgressionPushRequest(value: unknown): ProgressionPushRequest | null {
  if (!isRecord(value) || !isRecord(value.options) || !isRecord(value.snapshot)) return null;
  if (typeof value.options.forceFull !== "boolean") return null;
  const domains = value.options.domains;
  if (domains !== undefined && (!Array.isArray(domains) || domains.length > SYNC_DOMAINS.length ||
    !domains.every((domain) => SYNC_DOMAINS.includes(domain)))) return null;
  const sincePushAtByDomain = parseDomainCursors(value.options.sincePushAtByDomain);
  const progress = parseProgress(value.snapshot.progress);
  const lessonStars = parseLessonStars(value.snapshot.lessonStars);
  const weakQueue = parseWeakQueue(value.snapshot.weakQueue);
  const dailyQuestDays = parseDailyQuestDays(value.snapshot.dailyQuestDays);
  if (!sincePushAtByDomain || !progress || !lessonStars || !weakQueue || !dailyQuestDays) return null;
  return {
    options: { forceFull: value.options.forceFull, sincePushAtByDomain, ...(domains ? { domains } : {}) },
    snapshot: { dailyQuestDays, lessonStars, progress, weakQueue },
  };
}
