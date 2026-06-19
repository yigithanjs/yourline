export const NAVIGATION_LOADING_START_EVENT = "yourline:navigation-loading-start";

export function emitNavigationLoadingStart() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NAVIGATION_LOADING_START_EVENT));
}
