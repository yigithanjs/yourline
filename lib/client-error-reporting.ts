"use client";

import {
  createClientErrorReport,
  type ClientErrorArea,
} from "@/lib/client-error-report";

const sentFingerprints = new Set<string>();
const MAX_FINGERPRINTS = 25;

export function reportClientError(area: ClientErrorArea, error: unknown): void {
  if (process.env.NODE_ENV !== "production" || typeof window === "undefined") return;

  const report = createClientErrorReport(area, error, window.location.pathname);
  const payload = JSON.stringify(report);
  if (sentFingerprints.has(payload)) return;

  sentFingerprints.add(payload);
  if (sentFingerprints.size > MAX_FINGERPRINTS) {
    const oldest = sentFingerprints.values().next().value;
    if (oldest) sentFingerprints.delete(oldest);
  }

  if (typeof navigator.sendBeacon === "function") {
    const queued = navigator.sendBeacon(
      "/api/errors/client",
      new Blob([payload], { type: "application/json" }),
    );
    if (queued) return;
  }

  void fetch("/api/errors/client", {
    body: payload,
    cache: "no-store",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    method: "POST",
  }).catch(() => undefined);
}
