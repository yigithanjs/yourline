"use client";

import {
  warmMaia2BrowserEngineIfInstalled,
  type Maia2PredictOptions,
} from "@/lib/maia2/maia2-browser-engine";

const WARMUP_FALLBACK_DELAY_MS = 400;
const WARMUP_IDLE_TIMEOUT_MS = 1500;

export function scheduleInstalledMaia2Warmup(
  options: Maia2PredictOptions,
  onError?: (error: unknown) => void,
): () => void {
  if (typeof window === "undefined") return () => undefined;

  let cancelled = false;
  const run = () => {
    if (cancelled) return;
    void warmMaia2BrowserEngineIfInstalled(options).catch((error) => {
      if (!cancelled) onError?.(error);
    });
  };

  if (typeof window.requestIdleCallback === "function") {
    const idleId = window.requestIdleCallback(run, { timeout: WARMUP_IDLE_TIMEOUT_MS });
    return () => {
      cancelled = true;
      window.cancelIdleCallback(idleId);
    };
  }

  const timeoutId = window.setTimeout(run, WARMUP_FALLBACK_DELAY_MS);
  return () => {
    cancelled = true;
    window.clearTimeout(timeoutId);
  };
}
