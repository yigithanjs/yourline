// Maia-2 uses one category below 1100 and one for all ratings >= 2000.
export const MAIA2_RATING_OPTIONS = [1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000];
export const MAIA2_DEFAULT_MASTERY_RATING = 1800;

export function toMaia2RatingCategory(rating: number): number {
  if (!Number.isFinite(rating)) return 9;
  if (rating < 1100) return 0;
  if (rating >= 2000) return 10;
  return Math.max(1, Math.min(9, Math.floor((rating - 1100) / 100) + 1));
}

