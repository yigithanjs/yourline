import type { QuickPlaySessionSource } from "@/lib/quick-play-session-source";
import type { WeakQueueMode } from "@/lib/training-spaced-repetition";

const DEFAULT_REVIEW_DUE_LIMIT = 3;
const MAX_REVIEW_DUE_LIMIT = 10;

const REVIEW_DUE_SESSION_SOURCE_BY_MODE = {
  active: {
    mode: "focus",
    setId: "srs-review-active",
    setTitle: "Active weakness repair",
  },
  fixed: {
    mode: "focus",
    setId: "srs-review-fixed",
    setTitle: "Fixed retention review",
  },
} as const satisfies Record<WeakQueueMode, QuickPlaySessionSource>;

type SearchParamReader = {
  get(name: string): string | null;
};

export type ReviewDueRouteParams = {
  limit: number;
  mode: WeakQueueMode;
  source: string | null;
};

export function parseReviewDueLimitParam(value: string | null): number {
  if (value === null) return DEFAULT_REVIEW_DUE_LIMIT;
  const requestedLimit = Number(value);
  return Number.isFinite(requestedLimit)
    ? Math.max(1, Math.min(MAX_REVIEW_DUE_LIMIT, Math.floor(requestedLimit)))
    : DEFAULT_REVIEW_DUE_LIMIT;
}

export function parseReviewDueModeParam(value: string | null): WeakQueueMode {
  return value === "fixed" ? "fixed" : "active";
}

export function parseReviewDueRouteParams(
  searchParams: SearchParamReader,
): ReviewDueRouteParams {
  return {
    limit: parseReviewDueLimitParam(searchParams.get("limit")),
    mode: parseReviewDueModeParam(searchParams.get("mode")),
    source: searchParams.get("source"),
  };
}

export function resolveReviewDueSessionSource(
  mode: WeakQueueMode,
): QuickPlaySessionSource {
  return REVIEW_DUE_SESSION_SOURCE_BY_MODE[mode];
}
