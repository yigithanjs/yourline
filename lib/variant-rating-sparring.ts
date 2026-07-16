import "server-only";

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { createPrivateDataClient } from "@/lib/supabase/private-data";
import { fetchLichessPgn, isLichessApiError } from "@/lib/server/lichess-api";
import type { SupportedVariant } from "@/lib/variants/variant-runtime-types";

export const VARIANT_RATING_SPARRING_MIN_BUCKET = 700;
export const VARIANT_RATING_SPARRING_MAX_BUCKET = 2500;
export const VARIANT_RATING_SPARRING_BUCKET_STEP = 100;

export type VariantRatingSparringTrainAs = "white" | "black" | "either";
export type VariantRatingSparringSpeed = "bullet" | "blitz" | "rapid" | "classical";

export type VariantRatingSparringGameMetadata<V extends SupportedVariant = SupportedVariant> = {
  variant: V;
  sampledUsername: string;
  sampledBucket: number;
  sampledRating: number;
  trainSide: "white" | "black";
  speed: VariantRatingSparringSpeed;
  gameUrl: string | null;
  date: string | null;
  event: string | null;
  result: string | null;
  white: string;
  black: string;
  whiteRating: number;
  blackRating: number;
};

export type VariantRatingSparringSelection<V extends SupportedVariant = SupportedVariant> = {
  pgn: string;
  metadata: VariantRatingSparringGameMetadata<V>;
};

export type VariantRatingSparringSelectionDependencies = {
  fetchRecentGames?: (username: string) => Promise<string | null>;
  getPool?: (bucket: number) => Promise<string[]>;
  random?: () => number;
};

type ParsedVariantCandidate = {
  headers: Record<string, string>;
  pgn: string;
  plyCount: number;
};

type RatingPoolFile = {
  pools?: Record<string, string[]>;
};

type VariantFetchConfig = {
  label: string;
  localPoolFilename: string;
  pgnVariantTag: string;
  variant: SupportedVariant;
};

const VARIANT_CONFIGS: Record<SupportedVariant, VariantFetchConfig> = {
  atomic: {
    label: "Atomic",
    localPoolFilename: "lichess-atomic-rating-pools-2026-05.json",
    pgnVariantTag: "Atomic",
    variant: "atomic",
  },
  crazyhouse: {
    label: "Crazyhouse",
    localPoolFilename: "lichess-crazyhouse-rating-pools-2026-05.json",
    pgnVariantTag: "Crazyhouse",
    variant: "crazyhouse",
  },
};

const MAX_USERNAME_ATTEMPTS = 3;
const MAX_GAMES_PER_USERNAME = 20;
const MIN_GAME_PLIES = 20;
const bucketPoolCache = new Map<string, string[]>();
const localPoolCache = new Map<SupportedVariant, Record<string, string[]>>();

function getConfig(variant: SupportedVariant): VariantFetchConfig {
  return VARIANT_CONFIGS[variant];
}

function loadLocalPools(variant: SupportedVariant): Record<string, string[]> {
  const cached = localPoolCache.get(variant);
  if (cached) return cached;
  const poolPath = path.join(process.cwd(), "data", getConfig(variant).localPoolFilename);
  if (!existsSync(poolPath)) {
    localPoolCache.set(variant, {});
    return {};
  }
  try {
    const parsed = JSON.parse(readFileSync(poolPath, "utf8")) as RatingPoolFile;
    const pools = parsed.pools ?? {};
    localPoolCache.set(variant, pools);
    return pools;
  } catch {
    localPoolCache.set(variant, {});
    return {};
  }
}

function parseHeaders(pgn: string): Record<string, string> {
  return Object.fromEntries(
    [...pgn.matchAll(/^\[([^\s]+)\s+"(.*)"\]$/gm)].map((match) => [match[1], match[2]]),
  );
}

function countPgnPlies(pgn: string): number {
  const movetext = pgn
    .replace(/^\[[^\]]+\]\s*$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\([^)]*\)/g, " ");
  return movetext
    .split(/\s+/)
    .filter(
      (token) =>
        token &&
        !/^\d+\.(?:\.\.)?$/.test(token) &&
        !/^(?:1-0|0-1|1\/2-1\/2|\*)$/.test(token) &&
        !token.startsWith("$"),
    ).length;
}

function splitPgnBatch(value: string): string[] {
  const games: string[] = [];
  const current: string[] = [];
  for (const line of value.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("[Event ") && current.length > 0) {
      const game = current.join("\n").trim();
      if (game) games.push(game);
      current.length = 0;
    }
    current.push(line);
  }
  const finalGame = current.join("\n").trim();
  if (finalGame) games.push(finalGame);
  return games;
}

function parseRating(value: string | undefined): number | null {
  const rating = Number.parseInt(value ?? "", 10);
  return Number.isFinite(rating) ? rating : null;
}

export function normalizeVariantRatingSparringTrainAs(
  value: string | null,
): VariantRatingSparringTrainAs {
  if (value === "white" || value === "black" || value === "either") return value;
  return "either";
}

function classifySpeed(timeControl: string | undefined): VariantRatingSparringSpeed {
  if (!timeControl || timeControl === "-") return "bullet";
  const [baseText, incrementText = "0"] = timeControl.split("+");
  const base = Number.parseInt(baseText, 10);
  const increment = Number.parseInt(incrementText, 10);
  if (!Number.isFinite(base) || !Number.isFinite(increment)) return "bullet";
  const estimatedSeconds = base + increment * 40;
  if (estimatedSeconds < 180) return "bullet";
  if (estimatedSeconds < 480) return "blitz";
  if (estimatedSeconds < 1500) return "rapid";
  return "classical";
}

function normalizeLichessGameUrl(value: string | undefined): string | null {
  return value?.startsWith("https://lichess.org/") ? value : null;
}

function normalizeDate(value: string | undefined): string | null {
  if (!value || value === "????.??.??") return null;
  return value;
}

function pickRandomUsername(
  pool: string[],
  attemptedUsers: Set<string>,
  random: () => number,
): string | null {
  const remaining = pool.filter((username) => !attemptedUsers.has(username.toLowerCase()));
  if (!remaining.length) return null;
  return remaining[Math.floor(random() * remaining.length)] ?? null;
}

function wait(milliseconds: number): Promise<void> {
  if (milliseconds <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function getPoolForBucket(variant: SupportedVariant, bucket: number): Promise<string[]> {
  const cacheKey = `${variant}:${bucket}`;
  const cached = bucketPoolCache.get(cacheKey);
  if (cached) return cached;
  let pool: string[] = [];
  try {
    const supabase = createPrivateDataClient();
    const { data, error } = await supabase
      .from("rating_sparring_pools")
      .select("username")
      .eq("variant", variant)
      .eq("bucket", bucket);
    if (error) throw error;
    pool = ((data as { username: unknown }[] | null) ?? [])
      .map((row) => (typeof row.username === "string" ? row.username.trim() : ""))
      .filter(Boolean);
  } catch {
    pool = [];
  }
  if (!pool.length) pool = loadLocalPools(variant)[String(bucket)] ?? [];
  bucketPoolCache.set(cacheKey, pool);
  return pool;
}

export async function normalizeVariantRatingSparringBucket(
  variant: SupportedVariant,
  value: string | null,
): Promise<number | null> {
  const bucket = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(bucket)) return null;
  if (bucket < VARIANT_RATING_SPARRING_MIN_BUCKET || bucket > VARIANT_RATING_SPARRING_MAX_BUCKET) {
    return null;
  }
  if (bucket % VARIANT_RATING_SPARRING_BUCKET_STEP !== 0) return null;
  return (await getPoolForBucket(variant, bucket)).length > 0 ? bucket : null;
}

async function fetchRecentGames(
  variant: SupportedVariant,
  username: string,
): Promise<string | null> {
  const config = getConfig(variant);
  const url = new URL(`https://lichess.org/api/games/user/${encodeURIComponent(username)}`);
  url.searchParams.set("max", String(MAX_GAMES_PER_USERNAME));
  url.searchParams.set("moves", "true");
  url.searchParams.set("tags", "true");
  url.searchParams.set("rated", "true");
  url.searchParams.set("perfType", variant);
  url.searchParams.set("clocks", "false");
  url.searchParams.set("evals", "false");
  url.searchParams.set("opening", "false");
  url.searchParams.set("finished", "true");
  url.searchParams.set("ongoing", "false");
  url.searchParams.set("sort", "dateDesc");
  const pgn = (
    await fetchLichessPgn(url, {
      cacheSeconds: 300,
      userAgent: `yourline ${config.label} Rating Sparring`,
    })
  ).trim();
  return pgn.includes(`[Variant "${config.pgnVariantTag}"]`) ? pgn : null;
}

function buildCandidateSelection<V extends SupportedVariant>(
  variant: V,
  candidate: ParsedVariantCandidate,
  sampledUsername: string,
  bucket: number,
  trainAs: VariantRatingSparringTrainAs,
): VariantRatingSparringSelection<V> | null {
  const { headers } = candidate;
  if (candidate.plyCount < MIN_GAME_PLIES) return null;
  if (headers.Variant?.toLowerCase() !== variant) return null;
  if (!headers.Event?.toLowerCase().includes("rated")) return null;
  const white = headers.White ?? "";
  const black = headers.Black ?? "";
  const whiteRating = parseRating(headers.WhiteElo);
  const blackRating = parseRating(headers.BlackElo);
  if (!white || !black || whiteRating === null || blackRating === null) return null;

  const minRating = bucket;
  const maxRating = bucket === VARIANT_RATING_SPARRING_MAX_BUCKET ? Number.POSITIVE_INFINITY : bucket + 99;
  const whiteMatches = whiteRating >= minRating && whiteRating <= maxRating;
  const blackMatches = blackRating >= minRating && blackRating <= maxRating;
  if (!whiteMatches && !blackMatches) return null;

  const sampledLower = sampledUsername.toLowerCase();
  const sampledSide =
    white.toLowerCase() === sampledLower
      ? "white"
      : black.toLowerCase() === sampledLower
        ? "black"
        : null;
  if (!sampledSide) return null;
  const sampledRating = sampledSide === "white" ? whiteRating : blackRating;
  if (!headers.Result || headers.Result === "*") return null;
  if (trainAs !== "either" && trainAs !== sampledSide) return null;
  return {
    pgn: candidate.pgn,
    metadata: {
      variant,
      sampledUsername,
      sampledBucket: bucket,
      sampledRating,
      trainSide: sampledSide,
      speed: classifySpeed(headers.TimeControl),
      gameUrl: normalizeLichessGameUrl(headers.Site),
      date: normalizeDate(headers.Date),
      event: headers.Event ?? null,
      result: headers.Result ?? null,
      white,
      black,
      whiteRating,
      blackRating,
    },
  };
}

export async function selectVariantRatingSparringGame<V extends SupportedVariant>(
  {
    variant,
    bucket,
    trainAs,
  }: {
    variant: V;
    bucket: number;
    trainAs: VariantRatingSparringTrainAs;
  },
  dependencies: VariantRatingSparringSelectionDependencies = {},
): Promise<VariantRatingSparringSelection<V> | null> {
  const getPool = dependencies.getPool ?? ((selectedBucket) => getPoolForBucket(variant, selectedBucket));
  const fetchGames = dependencies.fetchRecentGames ?? ((username) => fetchRecentGames(variant, username));
  const random = dependencies.random ?? Math.random;
  const pool = await getPool(bucket);
  const attemptedUsers = new Set<string>();
  const usernames: string[] = [];

  for (let attempt = 0; attempt < MAX_USERNAME_ATTEMPTS; attempt += 1) {
    const username = pickRandomUsername(pool, attemptedUsers, random);
    if (!username) break;
    attemptedUsers.add(username.toLowerCase());
    usernames.push(username);
  }

  const lookups = usernames.map(async (username, index) => {
    await wait(index * 750);
    const pgnBatch = await fetchGames(username);
    if (!pgnBatch) throw new Error(`No recent ${variant} games.`);
    const candidates = splitPgnBatch(pgnBatch)
      .map((pgn) => ({ headers: parseHeaders(pgn), pgn, plyCount: countPgnPlies(pgn) }))
      .map((candidate) => buildCandidateSelection(variant, candidate, username, bucket, trainAs))
      .filter((selection): selection is VariantRatingSparringSelection<V> => selection !== null);
    const selection = candidates[Math.floor(random() * candidates.length)] ?? candidates[0] ?? null;
    if (!selection) throw new Error(`No matching ${variant} game.`);
    return selection;
  });

  try {
    return await Promise.any(lookups);
  } catch (error) {
    if (error instanceof AggregateError) {
      const rateLimitError = error.errors.find(
        (candidate) => isLichessApiError(candidate) && candidate.status === 429,
      );
      if (rateLimitError) throw rateLimitError;
    }
    return null;
  }
}
