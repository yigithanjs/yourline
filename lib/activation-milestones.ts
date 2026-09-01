"use client";

import {
  saveMarketingPreference,
  syncActivationState as syncActivationStateWithApi,
} from "@/lib/api/activation-client";
import {
  MARKETING_CONSENT_VERSION,
  type ActivationMilestoneName,
  type ActivationSyncRequest,
} from "@/lib/api/contracts/activation";
import { readBrowserSessionUserId } from "@/lib/browser-auth-session";

export { MARKETING_CONSENT_VERSION } from "@/lib/api/contracts/activation";
export type ActivationMilestone = ActivationMilestoneName;

const ACTIVATION_STORAGE_KEY = "yourline.activation.v1";

type LocalMarketingConsent = NonNullable<ActivationSyncRequest["marketingConsent"]>;

type LocalActivationState = ActivationSyncRequest & {
  syncedUserId: string | null;
  version: 1;
};

function createEmptyState(): LocalActivationState {
  return {
    marketingConsent: null,
    milestones: {},
    syncedUserId: null,
    version: 1,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.trunc(value)
    : null;
}

function parseState(value: unknown): LocalActivationState {
  if (!isRecord(value) || value.version !== 1) return createEmptyState();

  const milestones: LocalActivationState["milestones"] = {};
  for (const milestone of ["try_started", "position_completed", "signup_started"] as const) {
    const timestamp = isRecord(value.milestones)
      ? readTimestamp(value.milestones[milestone])
      : null;
    if (timestamp) milestones[milestone] = timestamp;
  }

  let marketingConsent: LocalMarketingConsent | null = null;
  if (isRecord(value.marketingConsent)) {
    const capturedAt = readTimestamp(value.marketingConsent.capturedAt);
    const { consented, source, version } = value.marketingConsent;
    if (
      capturedAt &&
      typeof consented === "boolean" &&
      typeof source === "string" &&
      source.length <= 64 &&
      typeof version === "string" &&
      version.length <= 64
    ) {
      marketingConsent = { capturedAt, consented, source, version };
    }
  }

  return {
    marketingConsent,
    milestones,
    syncedUserId: typeof value.syncedUserId === "string" ? value.syncedUserId : null,
    version: 1,
  };
}

function readLocalActivationState(): LocalActivationState {
  if (typeof window === "undefined") return createEmptyState();
  try {
    const raw = window.localStorage.getItem(ACTIVATION_STORAGE_KEY);
    return raw ? parseState(JSON.parse(raw) as unknown) : createEmptyState();
  } catch {
    return createEmptyState();
  }
}

function writeLocalActivationState(state: LocalActivationState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Activation measurement must never block training or authentication.
  }
}

function toSyncRequest(state: LocalActivationState): ActivationSyncRequest {
  return {
    marketingConsent: state.marketingConsent,
    milestones: state.milestones,
  };
}

export function recordActivationMilestone(
  milestone: ActivationMilestone,
  timestamp = Date.now(),
): boolean {
  const state = readLocalActivationState();
  if (state.milestones[milestone]) return false;
  state.milestones[milestone] = Math.trunc(timestamp);
  writeLocalActivationState(state);
  return true;
}

export function recordLocalMarketingConsent(
  consented: boolean,
  source: string,
  timestamp = Date.now(),
): void {
  const state = readLocalActivationState();
  state.marketingConsent = {
    capturedAt: Math.trunc(timestamp),
    consented,
    source: source.slice(0, 64),
    version: MARKETING_CONSENT_VERSION,
  };
  writeLocalActivationState(state);
}

export function clearLocalActivationState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVATION_STORAGE_KEY);
  } catch {
    // Ignore browser storage failures during logout or account deletion.
  }
}

export async function syncActivationMilestones(): Promise<void> {
  if (typeof window === "undefined") return;
  const userId = await readBrowserSessionUserId();
  if (!userId) return;

  let localState = readLocalActivationState();
  if (localState.syncedUserId && localState.syncedUserId !== userId) {
    localState = createEmptyState();
  }
  await syncActivationStateWithApi(toSyncRequest(localState));
  localState.syncedUserId = userId;
  writeLocalActivationState(localState);
}

export async function updateMarketingConsent(consented: boolean): Promise<void> {
  recordLocalMarketingConsent(consented, "settings");
  const userId = await readBrowserSessionUserId();
  if (!userId) throw new Error("Sign in to change email preferences.");

  let localState = readLocalActivationState();
  if (localState.syncedUserId && localState.syncedUserId !== userId) {
    localState = createEmptyState();
  }
  await saveMarketingPreference({ ...toSyncRequest(localState), consented });
  localState.syncedUserId = userId;
  writeLocalActivationState(localState);
}

export const __testing__ = {
  ACTIVATION_STORAGE_KEY,
  parseState,
  readLocalActivationState,
};
