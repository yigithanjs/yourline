const LEGACY_TRAIN_SET_PREFIX = "tp-";
const LEGACY_LESSON_SET_PREFIX = "lesson:";

export const LEGACY_TRAIN_SET_FALLBACK_HREF = "/dashboard";

export function parseLessonIdFromLegacySetId(setId: string): string | null {
  const trimmed = setId.trim();
  if (trimmed.startsWith(LEGACY_TRAIN_SET_PREFIX)) {
    const lessonId = trimmed.slice(LEGACY_TRAIN_SET_PREFIX.length).trim();
    return lessonId.length > 0 ? lessonId : null;
  }
  if (trimmed.startsWith(LEGACY_LESSON_SET_PREFIX)) {
    const lessonId = trimmed.slice(LEGACY_LESSON_SET_PREFIX.length).trim();
    return lessonId.length > 0 ? lessonId : null;
  }
  return null;
}

export function buildLegacyTrainSetLessonHref(lessonId: string): string {
  return `/train/lesson/${lessonId}`;
}
