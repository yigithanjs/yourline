"use client";

import { createClient as createBrowserClient } from "@/lib/supabase/client";
import { readBrowserSessionUserId } from "@/lib/browser-auth-session";
import { hasEnvVars } from "@/lib/utils";

const ANALYTICS_SESSION_ID_KEY = "yourline.analytics.session.v1";
const USER_ID_CACHE_TTL_MS = 15_000;

let cachedUserId: { value: string | null; expiresAt: number } | null = null;
const exposureDedupeKeys = new Set<string>();

export type AnalyticsEventName =
  | "lesson_started"
  | "lesson_completed"
  | "cleanup_started"
  | "cleanup_completed"
  | "paywall_exposed"
  | "upgrade_clicked"
  | "progress_sync_pull_applied"
  | "progress_sync_push_applied"
  | "progress_sync_conflict_resolved";

// Current write policy intentionally tracks only key KPI events.
const ALLOWED_ANALYTICS_EVENTS: ReadonlySet<AnalyticsEventName> = new Set([
  "lesson_completed",
  "paywall_exposed",
  "upgrade_clicked",
]);

type CommonTrackInput = {
  source?: string | null;
  route?: string | null;
};

type LessonStartedInput = CommonTrackInput & {
  lessonId: string;
  unitId: string | null;
  entrySurface: string;
};

type LessonCompletedInput = CommonTrackInput & {
  lessonId: string;
  unitId: string | null;
  setAccuracy: number;
  stars: number;
  completedPuzzles: number;
  durationSec?: number;
};

type CleanupStartedInput = CommonTrackInput & {
  mode: string;
  requestedLimit: number;
  dueCountAtStart: number;
  queueCountAtStart: number;
};

type CleanupCompletedInput = CommonTrackInput & {
  mode: string;
  attempted: number;
  removed: number;
  kept: number;
  setAccuracy: number;
};

type PaywallExposedInput = CommonTrackInput & {
  gateType: string;
  surface: string;
  remainingFreeToday?: number;
  oncePerRoute?: boolean;
};

type UpgradeClickedInput = CommonTrackInput & {
  gateType: string;
  surface: string;
  ctaVariant?: string;
};

type ProgressSyncEventInput = CommonTrackInput & {
  eventName:
    | "progress_sync_pull_applied"
    | "progress_sync_push_applied"
    | "progress_sync_conflict_resolved";
  changedDomains?: string[];
  affectedRows?: number;
  durationMs?: number;
  errorCode?: string;
};

function canTrackInRuntime(): boolean {
  return Boolean(hasEnvVars) && typeof window !== "undefined";
}

function toBoundedInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.floor(value));
}

function toBoundedAccuracy(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Number(value)));
}

function resolveRoute(explicitRoute?: string | null): string | null {
  if (explicitRoute && explicitRoute.trim().length > 0) return explicitRoute.trim();
  if (typeof window === "undefined") return null;
  return window.location.pathname || null;
}

function getOrCreateAnalyticsSessionId(): string {
  if (typeof window === "undefined") return "server";
  try {
    const existing = window.sessionStorage.getItem(ANALYTICS_SESSION_ID_KEY);
    if (existing && existing.trim().length > 0) return existing;
    const next = `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(ANALYTICS_SESSION_ID_KEY, next);
    return next;
  } catch {
    return `sess-${Date.now()}`;
  }
}

async function resolveCurrentUserId(): Promise<string | null> {
  if (!canTrackInRuntime()) return null;
  const now = Date.now();
  if (cachedUserId && cachedUserId.expiresAt > now) {
    return cachedUserId.value;
  }
  const userId = await readBrowserSessionUserId();
  cachedUserId = { value: userId, expiresAt: now + USER_ID_CACHE_TTL_MS };
  return userId;
}

async function trackAnalyticsEvent(params: {
  eventName: AnalyticsEventName;
  source?: string | null;
  route?: string | null;
  payload: Record<string, unknown>;
}): Promise<void> {
  if (!ALLOWED_ANALYTICS_EVENTS.has(params.eventName)) return;
  if (!canTrackInRuntime()) return;
  const userId = await resolveCurrentUserId();
  if (!userId) return;

  const supabase = createBrowserClient();
  const { error } = await supabase.from("analytics_events").insert({
    event_name: params.eventName,
    occurred_at: new Date().toISOString(),
    user_id: userId,
    session_id: getOrCreateAnalyticsSessionId(),
    route: resolveRoute(params.route),
    source: params.source ?? null,
    payload: params.payload,
  });

  if (error && process.env.NODE_ENV !== "production") {
    console.warn("[analytics-events] failed to insert event", params.eventName, error.message);
  }
}

export async function trackLessonStartedEvent(input: LessonStartedInput): Promise<void> {
  await trackAnalyticsEvent({
    eventName: "lesson_started",
    source: input.source ?? "training_path",
    route: input.route,
    payload: {
      lesson_id: input.lessonId,
      unit_id: input.unitId,
      entry_surface: input.entrySurface,
    },
  });
}

export async function trackLessonCompletedEvent(input: LessonCompletedInput): Promise<void> {
  const payload: Record<string, unknown> = {
    lesson_id: input.lessonId,
    unit_id: input.unitId,
    set_accuracy: toBoundedAccuracy(input.setAccuracy),
    stars: Math.max(0, Math.min(3, toBoundedInt(input.stars))),
    completed_puzzles: toBoundedInt(input.completedPuzzles),
  };
  if (input.durationSec !== undefined) {
    payload.duration_sec = toBoundedInt(input.durationSec);
  }
  await trackAnalyticsEvent({
    eventName: "lesson_completed",
    source: input.source ?? "training_path",
    route: input.route,
    payload,
  });
}

export async function trackCleanupStartedEvent(input: CleanupStartedInput): Promise<void> {
  await trackAnalyticsEvent({
    eventName: "cleanup_started",
    source: input.source ?? "cleanup",
    route: input.route,
    payload: {
      mode: input.mode,
      requested_limit: toBoundedInt(input.requestedLimit),
      due_count_at_start: toBoundedInt(input.dueCountAtStart),
      queue_count_at_start: toBoundedInt(input.queueCountAtStart),
    },
  });
}

export async function trackCleanupCompletedEvent(input: CleanupCompletedInput): Promise<void> {
  await trackAnalyticsEvent({
    eventName: "cleanup_completed",
    source: input.source ?? "cleanup",
    route: input.route,
    payload: {
      mode: input.mode,
      attempted: toBoundedInt(input.attempted),
      removed: toBoundedInt(input.removed),
      kept: toBoundedInt(input.kept),
      set_accuracy: toBoundedAccuracy(input.setAccuracy),
    },
  });
}

export async function trackPaywallExposedEvent(input: PaywallExposedInput): Promise<void> {
  const route = resolveRoute(input.route);
  const oncePerRoute = input.oncePerRoute ?? true;
  if (oncePerRoute) {
    const dedupeKey = `${input.gateType}|${input.surface}|${route ?? ""}`;
    if (exposureDedupeKeys.has(dedupeKey)) return;
    exposureDedupeKeys.add(dedupeKey);
  }
  await trackAnalyticsEvent({
    eventName: "paywall_exposed",
    source: input.source ?? "paywall",
    route: route ?? input.route,
    payload: {
      gate_type: input.gateType,
      surface: input.surface,
      ...(input.remainingFreeToday !== undefined
        ? { remaining_free_today: toBoundedInt(input.remainingFreeToday) }
        : {}),
    },
  });
}

export async function trackUpgradeClickedEvent(input: UpgradeClickedInput): Promise<void> {
  await trackAnalyticsEvent({
    eventName: "upgrade_clicked",
    source: input.source ?? "upgrade",
    route: input.route,
    payload: {
      gate_type: input.gateType,
      surface: input.surface,
      ...(input.ctaVariant ? { cta_variant: input.ctaVariant } : {}),
    },
  });
}

export async function trackProgressionSyncEvent(input: ProgressSyncEventInput): Promise<void> {
  await trackAnalyticsEvent({
    eventName: input.eventName,
    source: input.source ?? "progress_sync",
    route: input.route,
    payload: {
      ...(input.changedDomains && input.changedDomains.length > 0
        ? { changed_domains: input.changedDomains }
        : {}),
      ...(typeof input.affectedRows === "number"
        ? { affected_rows: toBoundedInt(input.affectedRows) }
        : {}),
      ...(typeof input.durationMs === "number"
        ? { duration_ms: toBoundedInt(input.durationMs) }
        : {}),
      ...(input.errorCode ? { error_code: input.errorCode } : {}),
    },
  });
}
