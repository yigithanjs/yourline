type NavigatorWithDeviceHints = Navigator & {
  deviceMemory?: number;
  userAgentData?: {
    mobile?: boolean;
  };
};

function matchesMedia(win: Window, query: string): boolean {
  if (typeof win.matchMedia !== "function") return false;
  return win.matchMedia(query).matches;
}

export function resolveIsMobileAnalysisProfile(win: Window | undefined): boolean {
  if (!win) return false;
  const nav = win.navigator as NavigatorWithDeviceHints;
  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : null;
  const deviceMemory =
    typeof nav.deviceMemory === "number" ? nav.deviceMemory : null;

  if (nav.userAgentData?.mobile) return true;

  const phoneViewport = matchesMedia(win, "(max-width: 767px)");
  const compactTouchViewport =
    matchesMedia(win, "(max-width: 900px)") && matchesMedia(win, "(pointer: coarse)");
  const constrainedDevice =
    matchesMedia(win, "(pointer: coarse)") &&
    ((hardwareConcurrency !== null && hardwareConcurrency <= 4) ||
      (deviceMemory !== null && deviceMemory <= 4));

  return phoneViewport || compactTouchViewport || constrainedDevice;
}
