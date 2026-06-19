export const DASHBOARD_TRAINING_DATA_REFRESH_EVENT = "yourline:dashboard-training-data-refresh";

export function emitDashboardTrainingDataRefresh(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(DASHBOARD_TRAINING_DATA_REFRESH_EVENT));
  } catch {
    // ignore browser event issues
  }
}
