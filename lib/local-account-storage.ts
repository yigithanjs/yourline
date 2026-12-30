import { readStorageJson, readStorageText, removeStorageKey } from "@/lib/client-storage";
import { emitDashboardTrainingDataRefresh } from "@/lib/dashboard-data-events";
import { clearDailyQuestHistory } from "@/lib/daily-quest-history-storage";
import { clearTrainingFocus } from "@/lib/training-focus-storage";
import { clearTrainingPathProgress, forgetClassic, preserveClassic } from "@/lib/training-path-progress";
import { clearTrainingSessions } from "@/lib/training-session-storage";
import { clearWeakPositionQueue, preserveReviews, forgetReviews } from "@/lib/training-spaced-repetition";

const ACTIVE_PROGRESSION_USER_KEY = "yourline.progression.active-user.v1";
const PROGRESSION_SYNC_METADATA_KEY = "yourline.progression.sync-meta.v1";
const DASHBOARD_SCROLL_POSITION_KEY = "yourline.dashboard.training-path.scrollY.v1";
const DASHBOARD_LESSON_STATUS_SNAPSHOT_KEY =
  "yourline.dashboard.training-path.lesson-statuses.v1";

export function clearLocalAccountData({ deleting = false } = {}): void {
  const owner = readStorageText(ACTIVE_PROGRESSION_USER_KEY);
  let retry: (() => boolean) | null = null;
  let retryClassic: (() => boolean) | null = null;
  if (owner && deleting) {
    forgetReviews(owner);
    forgetClassic(owner);
  }
  if (owner && !deleting) {
    const metadata = readStorageJson<{ lastPushAtByDomain?: { user_weak_queue?: number; user_lesson_stars?: number } } | null>(
      PROGRESSION_SYNC_METADATA_KEY, { fallback: null },
    );
    retryClassic = preserveClassic(owner, metadata?.lastPushAtByDomain?.user_lesson_stars);
    const confirmed = metadata?.lastPushAtByDomain?.user_weak_queue;
    retry = preserveReviews(owner, typeof confirmed === "number" && Number.isFinite(confirmed) ? confirmed : null);
  }
  clearTrainingFocus();
  clearTrainingPathProgress();
  clearTrainingSessions();
  clearDailyQuestHistory();
  clearWeakPositionQueue();
  retry?.();
  retryClassic?.();

  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(DASHBOARD_SCROLL_POSITION_KEY);
      window.sessionStorage.removeItem(DASHBOARD_LESSON_STATUS_SNAPSHOT_KEY);
    } catch {
      // Ignore browser sessionStorage failures.
    }
  }

  removeStorageKey(ACTIVE_PROGRESSION_USER_KEY);
  removeStorageKey(PROGRESSION_SYNC_METADATA_KEY);
  emitDashboardTrainingDataRefresh();
}
