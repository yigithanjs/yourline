import "server-only";

import type {
  ActivationSyncRequest,
  MarketingConsentRequest,
} from "@/lib/api/contracts/activation";

const MILESTONES = ["position_completed", "signup_started", "try_started"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

export function parseActivationSyncRequest(value: unknown): ActivationSyncRequest | null {
  if (!isRecord(value) || !isRecord(value.milestones)) return null;
  const milestones: ActivationSyncRequest["milestones"] = {};
  for (const milestone of MILESTONES) {
    const timestamp = value.milestones[milestone];
    if (timestamp === undefined) continue;
    if (!isTimestamp(timestamp)) return null;
    milestones[milestone] = timestamp;
  }

  let marketingConsent: ActivationSyncRequest["marketingConsent"] = null;
  if (value.marketingConsent !== null) {
    if (!isRecord(value.marketingConsent)) return null;
    const { capturedAt, consented, source, version } = value.marketingConsent;
    if (
      !isTimestamp(capturedAt) ||
      typeof consented !== "boolean" ||
      typeof source !== "string" ||
      source.length === 0 ||
      source.length > 64 ||
      typeof version !== "string" ||
      version.length === 0 ||
      version.length > 64
    ) {
      return null;
    }
    marketingConsent = { capturedAt, consented, source, version };
  }

  return { marketingConsent, milestones };
}

export function parseMarketingConsentRequest(value: unknown): MarketingConsentRequest | null {
  if (!isRecord(value) || typeof value.consented !== "boolean") return null;
  const activation = parseActivationSyncRequest(value);
  return activation ? { ...activation, consented: value.consented } : null;
}
