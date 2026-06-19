export const LICHESS_USERNAME_PATTERN = /^[a-zA-Z0-9_-]{2,30}$/;
export const LICHESS_STANDARD_PERF_TYPES = [
  "ultraBullet",
  "bullet",
  "blitz",
  "rapid",
  "classical",
  "correspondence",
] as const;

export function normalizeLichessUsername(value: string): string | null {
  const normalized = value.trim();
  if (!LICHESS_USERNAME_PATTERN.test(normalized)) return null;
  return normalized;
}

export function buildLichessLatestGameUrl(username: string): string {
  return buildLichessRecentGamesUrl(username, 1);
}

export function buildLichessRecentGamesUrl(username: string, maxGames: number): string {
  const url = new URL(`https://lichess.org/api/games/user/${encodeURIComponent(username)}`);
  url.searchParams.set("max", String(clampLichessRecentGameLimit(maxGames)));
  url.searchParams.set("moves", "true");
  url.searchParams.set("tags", "true");
  url.searchParams.set("perfType", LICHESS_STANDARD_PERF_TYPES.join(","));
  url.searchParams.set("clocks", "false");
  url.searchParams.set("evals", "false");
  url.searchParams.set("opening", "true");
  url.searchParams.set("finished", "true");
  url.searchParams.set("ongoing", "false");
  url.searchParams.set("sort", "dateDesc");
  return url.toString();
}

export function clampLichessRecentGameLimit(value: number): number {
  if (!Number.isFinite(value)) return 10;
  return Math.max(1, Math.min(20, Math.floor(value)));
}

export function looksLikePgn(value: string): boolean {
  const normalized = value.trim();
  return normalized.includes("[Event ") && /\d+\.\s/.test(normalized);
}

export function isStandardLichessVariant(value: string | null | undefined): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return normalized.length === 0 || normalized === "standard";
}

export function getPgnHeaderValue(pgn: string, headerName: string): string | null {
  const escapedName = headerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = pgn.match(new RegExp(`^\\[${escapedName}\\s+"([^"]*)"\\]`, "m"));
  return match?.[1] ?? null;
}

export function isStandardChessPgn(pgn: string): boolean {
  return isStandardLichessVariant(getPgnHeaderValue(pgn, "Variant"));
}

export function splitPgnGames(value: string): string[] {
  return value
    .replace(/\r\n/g, "\n")
    .split(/(?=^\[Event\s+")/m)
    .map((entry) => entry.trim())
    .filter((entry) => looksLikePgn(entry));
}
