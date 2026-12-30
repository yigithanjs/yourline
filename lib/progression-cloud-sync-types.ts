import type { DailyQuestHistory } from "@/lib/daily-quest-history-storage";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";
import type {
  TrainingPathLessonProgress,
  TrainingPathProgress,
} from "@/lib/training-path-progress";
import type { WeakPositionReview } from "@/lib/training-spaced-repetition";

export const SYNC_PULL_DELTA_SKEW_MS = 20_000;
export const SYNC_PUSH_DELTA_SKEW_MS = 10_000;
export const PROGRESSION_SYNC_METADATA_VERSION = 2;
export const SYNC_DOMAINS = [
  "user_progress",
  "user_lesson_stars",
  "user_weak_queue",
  "user_daily_quest_days",
] as const;

export type SyncDomain = (typeof SYNC_DOMAINS)[number];
export type DomainSyncCursors = Record<SyncDomain, number | null>;

export type SyncMetadata = {
  version: typeof PROGRESSION_SYNC_METADATA_VERSION;
  lastPullAt: number | null;
  lastPushAt: number | null;
  syncVersion: number;
  lastPullAtByDomain: DomainSyncCursors;
  lastPushAtByDomain: DomainSyncCursors;
};

export type LocalProgressRow = {
  currentUnitId: string | null;
  currentLessonId: string | null;
  streakDays: number;
  streakAnchorDate: string | null;
  totalSessions: number;
  sessionsThisWeek: number;
  sessionsWeekKey: string;
  updatedAt: number;
};

export type CloudProgressRow = {
  current_unit_id: string | null;
  current_lesson_id: string | null;
  streak_days: number;
  streak_anchor_date: string | null;
  total_sessions: number;
  sessions_this_week: number;
  sessions_week_key: string | null;
  updated_at: string | null;
} | null;

export type CloudLessonStarRow = {
  lesson_id: string;
  best_stars: number;
  best_accuracy: number | null;
  attempts: number;
  last_accuracy: number | null;
  updated_at: string | null;
};

export type CloudWeakQueueRow = {
  position_id: string;
  next_review_at: string | null;
  interval_days: number;
  ease_factor: number;
  attempts: number;
  last_accuracy: number;
  fingerprint_slug: string | null;
  deleted_at: string | null;
  updated_at: string | null;
};

export type CloudDailyQuestRow = {
  day_key: string;
  completed_quest_ids: string[] | null;
  all_completed: boolean;
  updated_at: string | null;
};

export type CloudSnapshot = {
  progress: CloudProgressRow;
  lessonStars: CloudLessonStarRow[];
  weakQueue: CloudWeakQueueRow[];
  dailyQuestDays: CloudDailyQuestRow[];
};

export type CloudFetchOptions = {
  sinceByDomain: Record<SyncDomain, string | null>;
};

export type CloudPushOptions = {
  domains?: SyncDomain[];
  forceFull: boolean;
  sincePushAtByDomain: DomainSyncCursors;
};

export type LocalSnapshot = {
  sessions: TrainingSessionEntry[];
  trainingPathProgress: TrainingPathProgress;
  weakQueue: WeakPositionReview[];
  dailyQuestHistory: DailyQuestHistory;
  userProgress: LocalProgressRow;
};

export type MergeDiagnostics = {
  conflictDomains: SyncDomain[];
  conflictRows: number;
};

export type MergeOutcome = {
  mergedProgress: LocalProgressRow;
  mergedTrainingPathProgress: TrainingPathProgress;
  mergedWeakQueue: WeakPositionReview[];
  mergedDailyQuestHistory: DailyQuestHistory;
  diagnostics: MergeDiagnostics;
};

export type ApplyLocalOutcome = {
  changedDomains: SyncDomain[];
  changedRows: number;
};

export type CloudProgressCounters = {
  totalSessions: number;
  sessionsThisWeek: number;
  sessionsWeekKey: string;
};

export type ProgressionCloudPullResult = {
  progressCounters: CloudProgressCounters | null;
  appliedAnyCloudState: boolean;
  reviewsAvailable: boolean;
};

export type CloudFetchResult = {
  snapshot: CloudSnapshot;
  successfulDomains: SyncDomain[];
};

export type CloudPushResult = {
  changedDomains: SyncDomain[];
  successfulDomains: SyncDomain[];
  affectedRows: number;
};

export type LessonProgressEntry = TrainingPathLessonProgress;
