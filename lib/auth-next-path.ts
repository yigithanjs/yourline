const DEFAULT_NEXT_PATH = "/dashboard";

export function sanitizeNextPath(
  next: string | null | undefined,
  fallback: string = DEFAULT_NEXT_PATH,
): string {
  if (!next) return fallback;
  const normalized = next.trim();
  if (!normalized.startsWith("/") || normalized.startsWith("//")) {
    return fallback;
  }

  try {
    const parsed = new URL(normalized, "https://yourline.local");
    const safe = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    if (!safe.startsWith("/") || safe.startsWith("//")) {
      return fallback;
    }
    return safe;
  } catch {
    return fallback;
  }
}
