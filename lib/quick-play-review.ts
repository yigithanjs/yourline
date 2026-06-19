import type { WeakQueueMode } from "@/lib/training-spaced-repetition";

export const LEGACY_REVIEW_SET_ID = "srs-review";
export const ACTIVE_REVIEW_SET_ID = "srs-review-active";
export const FIXED_REVIEW_SET_ID = "srs-review-fixed";

export function resolveReviewQueueMode(setId: string | null | undefined): WeakQueueMode | null {
  if (!setId) return null;
  if (setId === FIXED_REVIEW_SET_ID) return "fixed";
  if (setId === ACTIVE_REVIEW_SET_ID || setId === LEGACY_REVIEW_SET_ID) return "active";
  return null;
}

export function resolveReviewRestartHref(setId: string | null | undefined): string {
  if (setId === FIXED_REVIEW_SET_ID) {
    return "/train/review-due?mode=fixed&limit=3&source=review_lab";
  }
  return "/train/review-due?mode=active&limit=3&source=review_lab";
}
