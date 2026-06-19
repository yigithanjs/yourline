export const MAIA2_DEFAULT_MASTERY_RATING = 2200;

export function toMaia2RatingCategory(rating: number): number {
  if (!Number.isFinite(rating)) return 9;
  if (rating < 1100) return 0;
  if (rating >= 2000) return 10;
  return Math.max(1, Math.min(9, Math.floor((rating - 1100) / 100) + 1));
}

