import { removeStorageKey } from "@/lib/client-storage";
import { emitDashboardTrainingDataRefresh } from "@/lib/dashboard-data-events";
import { clearDailyQuestHistory } from "@/lib/daily-quest-history-storage";
import { clearTrainingFocus } from "@/lib/training-focus-storage";
import { clearTrainingPathProgress } from "@/lib/training-path-progress";
import { clearTrainingSessions } from "@/lib/training-session-storage";
import { clearWeakPositionQueue } from "@/lib/training-spaced-repetition";

const ACTIVE_PROGRESSION_USER_KEY = "yourline.progression.active-user.v1";
const PROGRESSION_SYNC_METADATA_KEY = "yourline.progression.sync-meta.v1";
const DASHBOARD_SCROLL_POSITION_KEY = "yourline.dashboard.training-path.scrollY.v1";
const DASHBOARD_LESSON_STATUS_SNAPSHOT_KEY =
  "yourline.dashboard.training-path.lesson-statuses.v1";

export function clearLocalAccountData(): void {
  clearTrainingFocus();
  clearTrainingPathProgress();
  clearTrainingSessions();
  clearDailyQuestHistory();
  clearWeakPositionQueue();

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
