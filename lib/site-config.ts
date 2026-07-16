export const SITE_NAME = "yourline";
export const SITE_DESCRIPTION =
  "Play critical moments from real chess games, commit to your own line, and compare it with the game continuation.";

function normalizeSiteUrl(value: string | undefined): string {
  const fallback = "https://www.yourline.app";
  if (!value) return fallback;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.hostname !== "localhost") return fallback;
    return url.origin;
  } catch {
    return fallback;
  }
}

export const SITE_URL = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
