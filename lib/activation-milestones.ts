"use client";

import { createClient } from "@/lib/supabase/client";

export const MARKETING_CONSENT_VERSION = "2026-07-16";

const ACTIVATION_STORAGE_KEY = "yourline.activation.v1";
const DAY_MS = 24 * 60 * 60 * 1_000;

export type ActivationMilestone =
  | "try_started"
  | "position_completed"
  | "signup_started";

type LocalMarketingConsent = {
  capturedAt: number;
  consented: boolean;
  source: string;
  version: string;
};

type LocalActivationState = {
  marketingConsent: LocalMarketingConsent | null;
  milestones: Partial<Record<ActivationMilestone, number>>;
  syncedUserId: string | null;
  version: 1;
};

type ActivationRow = {
  account_created_at: string;
  first_authenticated_at: string | null;
  marketing_consent_at: string | null;
  marketing_consent_source: string | null;
  marketing_consent_version: string | null;
  marketing_consent_withdrawn_at: string | null;
  position_completed_at: string | null;
  returned_day_1_at: string | null;
  signup_started_at: string | null;
  try_started_at: string | null;
  user_id: string;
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
  if (isRecord(value.milestones)) {
    for (const milestone of ["try_started", "position_completed", "signup_started"] as const) {
      const timestamp = readTimestamp(value.milestones[milestone]);
      if (timestamp) milestones[milestone] = timestamp;
    }
  }

  let marketingConsent: LocalMarketingConsent | null = null;
  if (isRecord(value.marketingConsent)) {
    const capturedAt = readTimestamp(value.marketingConsent.capturedAt);
    const consented = value.marketingConsent.consented;
    const source = value.marketingConsent.source;
    const version = value.marketingConsent.version;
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

function toIso(timestamp: number | undefined): string | null {
  return timestamp ? new Date(timestamp).toISOString() : null;
}

function earliestIso(current: string | null | undefined, candidate: string | null): string | null {
  if (!current) return candidate;
  if (!candidate) return current;
  return Date.parse(candidate) < Date.parse(current) ? candidate : current;
}

function activationRowsMatch(left: ActivationRow, right: ActivationRow): boolean {
  return (Object.keys(right) as Array<keyof ActivationRow>).every(
    (key) => left[key] === right[key],
  );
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
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  let localState = readLocalActivationState();
  if (localState.syncedUserId && localState.syncedUserId !== user.id) {
    localState = createEmptyState();
  }

  const { data, error: readError } = await supabase
    .from("user_activation")
    .select(
      "user_id, account_created_at, try_started_at, position_completed_at, signup_started_at, first_authenticated_at, returned_day_1_at, marketing_consent_at, marketing_consent_version, marketing_consent_source, marketing_consent_withdrawn_at",
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (readError) throw readError;

  const existing = (data as ActivationRow | null) ?? null;
  const now = Date.now();
  const accountCreatedAt = existing?.account_created_at ?? user.created_at ?? new Date(now).toISOString();
  const accountCreatedMs = Date.parse(accountCreatedAt);
  const consent = localState.marketingConsent;
  const consentAt = consent?.consented ? new Date(consent.capturedAt).toISOString() : null;

  const nextRow: ActivationRow = {
    user_id: user.id,
    account_created_at: accountCreatedAt,
    try_started_at: earliestIso(existing?.try_started_at, toIso(localState.milestones.try_started)),
    position_completed_at: earliestIso(
      existing?.position_completed_at,
      toIso(localState.milestones.position_completed),
    ),
    signup_started_at: earliestIso(
      existing?.signup_started_at,
      toIso(localState.milestones.signup_started),
    ),
    first_authenticated_at: existing?.first_authenticated_at ?? new Date(now).toISOString(),
    returned_day_1_at:
      existing?.returned_day_1_at ??
      (Number.isFinite(accountCreatedMs) && now - accountCreatedMs >= DAY_MS
        ? new Date(now).toISOString()
        : null),
    marketing_consent_at: earliestIso(existing?.marketing_consent_at, consentAt),
    marketing_consent_version:
      existing?.marketing_consent_version ?? (consent?.consented ? consent.version : null),
    marketing_consent_source:
      existing?.marketing_consent_source ?? (consent?.consented ? consent.source : null),
    marketing_consent_withdrawn_at: existing?.marketing_consent_withdrawn_at ?? null,
  };

  localState.syncedUserId = user.id;
  if (existing && activationRowsMatch(existing, nextRow)) {
    writeLocalActivationState(localState);
    return;
  }

  const { error: writeError } = await supabase
    .from("user_activation")
    .upsert(nextRow, { onConflict: "user_id" });
  if (writeError) throw writeError;

  writeLocalActivationState(localState);
}

export async function updateMarketingConsent(consented: boolean): Promise<void> {
  recordLocalMarketingConsent(consented, "settings");
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Sign in to change email preferences.");

  await syncActivationMilestones();
  const timestamp = new Date().toISOString();
  const { error } = await supabase
    .from("user_activation")
    .update(
      consented
        ? {
            marketing_consent_at: timestamp,
            marketing_consent_source: "settings",
            marketing_consent_version: MARKETING_CONSENT_VERSION,
            marketing_consent_withdrawn_at: null,
          }
        : { marketing_consent_withdrawn_at: timestamp },
    )
    .eq("user_id", user.id);
  if (error) throw error;
}

export const __testing__ = {
  ACTIVATION_STORAGE_KEY,
  parseState,
  readLocalActivationState,
};
