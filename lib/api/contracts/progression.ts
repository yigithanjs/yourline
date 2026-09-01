import type { DailyQuestDayEntry } from "@/lib/daily-quest-history-storage";
import type {
  CloudFetchOptions,
  CloudFetchResult,
  CloudPushOptions,
  CloudPushResult,
  LocalProgressRow,
} from "@/lib/progression-cloud-sync-types";
import type { TrainingPathLessonProgress } from "@/lib/training-path-progress";
import type { WeakPositionReview } from "@/lib/training-spaced-repetition";

export type ProgressionSnapshotQuery = CloudFetchOptions;

export type ProgressionPushSnapshot = {
  dailyQuestDays: DailyQuestDayEntry[];
  lessonStars: TrainingPathLessonProgress[];
  progress: LocalProgressRow;
  weakQueue: WeakPositionReview[];
};

export type ProgressionPushRequest = {
  options: CloudPushOptions;
  snapshot: ProgressionPushSnapshot;
};

export type ProgressionSnapshotResponse = CloudFetchResult | { error: string };
export type ProgressionPushResponse = CloudPushResult | { error: string };
