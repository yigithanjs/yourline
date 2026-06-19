import { Chess } from "chess.js";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { isStandardLichessVariant, looksLikePgn } from "@/lib/lichess-latest-game";
import { createPrivateDataClient } from "@/lib/supabase/private-data";

export const RATING_SPARRING_MIN_BUCKET = 700;
export const RATING_SPARRING_MAX_BUCKET = 2500;
export const RATING_SPARRING_BUCKET_STEP = 100;

export const RATING_SPARRING_SPEEDS = ["rapid", "blitz", "classical"] as const;
export type RatingSparringSpeed = (typeof RATING_SPARRING_SPEEDS)[number];

export type RatingSparringTrainAs = "white" | "black" | "either";

export type RatingSparringGameMetadata = {
  sampledUsername: string;
  sampledBucket: number;
  sampledRating: number;
  trainSide: "white" | "black";
  speed: RatingSparringSpeed;
  gameUrl: string | null;
  date: string | null;
  event: string | null;
  result: string | null;
  white: string;
  black: string;
  whiteRating: number;
  blackRating: number;
};

export type RatingSparringSelection = {
  pgn: string;
  metadata: RatingSparringGameMetadata;
};

export type RatingSparringPlayerGames = {
  candidates: RatingSparringSelection[];
  sampledUsername: string;
};

type RatingPoolFile = {
  pools?: Record<string, string[]>;
};

type ParsedPgnGame = {
  pgn: string;
  headers: Record<string, string>;
  plyCount: number;
};

export type RatingSparringSelectionDependencies = {
  fetchRecentGames?: (
    username: string,
    speeds: RatingSparringSpeed[],
  ) => Promise<string | null>;
  getPool?: (bucket: number) => Promise<string[]>;
  random?: () => number;
};

const MIN_GAME_PLIES = 35;
const MAX_GAMES_PER_USERNAME = 20;
const LICHESS_REQUEST_TIMEOUT_MS = 5_000;
const RATING_POOL_PATH = path.join(
  process.cwd(),
  "data",
  "lichess-rating-pools-2026-03-500k.json",
);

let cachedRatingPools: Record<string, string[]> | null = null;
const bucketPoolCache = new Map<number, string[]>();

function loadRatingPools(): Record<string, string[]> {
  if (cachedRatingPools) return cachedRatingPools;
  if (!existsSync(RATING_POOL_PATH)) {
    cachedRatingPools = {};
    return cachedRatingPools;
  }

  try {
    const parsed = JSON.parse(readFileSync(RATING_POOL_PATH, "utf8")) as RatingPoolFile;
    cachedRatingPools = parsed.pools ?? {};
  } catch {
    cachedRatingPools = {};
  }
  return cachedRatingPools;
}

export function getRatingSparringBuckets(): number[] {
  const ratingPools = loadRatingPools();
  const buckets: number[] = [];
  for (
    let bucket = RATING_SPARRING_MIN_BUCKET;
    bucket <= RATING_SPARRING_MAX_BUCKET;
    bucket += RATING_SPARRING_BUCKET_STEP
  ) {
    if ((ratingPools[String(bucket)] ?? []).length > 0) {
      buckets.push(bucket);
    }
  }
  return buckets;
}

export async function normalizeRatingSparringBucket(value: string | null): Promise<number | null> {
  const bucket = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(bucket)) return null;
  if (bucket < RATING_SPARRING_MIN_BUCKET || bucket > RATING_SPARRING_MAX_BUCKET) return null;
  if (bucket % RATING_SPARRING_BUCKET_STEP !== 0) return null;
  if ((await getRatingSparringPoolForBucket(bucket)).length === 0) return null;
  return bucket;
}

export function normalizeRatingSparringSpeeds(value: string | null): RatingSparringSpeed[] {
  const requested = (value ?? "")
    .split(",")
    .map((speed) => speed.trim().toLowerCase())
    .filter(Boolean);
  const speeds = requested.filter((speed): speed is RatingSparringSpeed =>
    RATING_SPARRING_SPEEDS.includes(speed as RatingSparringSpeed),
  );
  return speeds.length > 0 ? [...new Set(speeds)] : ["rapid", "blitz", "classical"];
}

export function normalizeRatingSparringTrainAs(value: string | null): RatingSparringTrainAs {
  if (value === "white" || value === "black" || value === "either") return value;
  return "either";
}

export async function selectRatingSparringGame({
  bucket,
  speeds,
  trainAs,
}: {
  bucket: number;
  speeds: RatingSparringSpeed[];
  trainAs: RatingSparringTrainAs;
}, dependencies: RatingSparringSelectionDependencies = {}): Promise<RatingSparringSelection | null> {
  const result = await selectRatingSparringPlayerGames(
    { bucket, speeds, trainAs },
    dependencies,
  );
  if (!result) return null;
  const random = dependencies.random ?? Math.random;
  return result.candidates[Math.floor(random() * result.candidates.length)] ??
    result.candidates[0] ??
    null;
}

export async function selectRatingSparringPlayerGames({
  bucket,
  speeds,
  trainAs,
  excludedUsernames = [],
}: {
  bucket: number;
  speeds: RatingSparringSpeed[];
  trainAs: RatingSparringTrainAs;
  excludedUsernames?: string[];
}, dependencies: RatingSparringSelectionDependencies = {}): Promise<RatingSparringPlayerGames | null> {
  const fetchGames = dependencies.fetchRecentGames ?? fetchRecentLichessGames;
  const getPool = dependencies.getPool ?? getRatingSparringPoolForBucket;
  const random = dependencies.random ?? Math.random;
  const pool = await getPool(bucket);
  const attemptedUsers = new Set(excludedUsernames.map((username) => username.toLowerCase()));
  const username = pickRandomUsername(pool, attemptedUsers, random);
  if (!username) return null;
  let pgnBatch: string | null = null;
  try {
    pgnBatch = await fetchGames(username, speeds);
  } catch {
    return { candidates: [], sampledUsername: username };
  }
  if (!pgnBatch) return { candidates: [], sampledUsername: username };
  const games = splitPgnBatch(pgnBatch)
    .map(parsePgnGame)
    .filter((game): game is ParsedPgnGame => game !== null);
  const matchingGames = games
    .map((game) => buildRatingSparringSelection(game, username, bucket, speeds, trainAs))
    .filter((game): game is RatingSparringSelection => game !== null);

  return {
    candidates: matchingGames,
    sampledUsername: username,
  };
}

async function getRatingSparringPoolForBucket(bucket: number): Promise<string[]> {
  const cachedPool = bucketPoolCache.get(bucket);
  if (cachedPool) return cachedPool;

  try {
    const supabase = createPrivateDataClient();

    // Try querying with the variant filter first (requires migration
    // 20260608_add_rating_sparring_variants.sql to have been applied).
    // If the column does not exist yet, fall back to querying without it so
    // Standard Rating Sparring keeps working on pre-migration deployments.
    let rows: { username: unknown }[] | null = null;
    const withVariant = await supabase
      .from("rating_sparring_pools")
      .select("username")
      .eq("variant", "standard")
      .eq("bucket", bucket);

    if (!withVariant.error) {
      rows = withVariant.data as { username: unknown }[] | null;
    } else {
      // Migration not applied — fall back to querying without variant column.
      const withoutVariant = await supabase
        .from("rating_sparring_pools")
        .select("username")
        .eq("bucket", bucket);
      if (withoutVariant.error) {
        throw withoutVariant.error;
      }
      rows = withoutVariant.data as { username: unknown }[] | null;
    }

    const pool = (rows ?? [])
      .map((row) => (typeof row.username === "string" ? row.username.trim() : ""))
      .filter((username) => username.length > 0);
    bucketPoolCache.set(bucket, pool);
    return pool;
  } catch {
    const fallbackPool = loadRatingPools()[String(bucket)] ?? [];
    bucketPoolCache.set(bucket, fallbackPool);
    return fallbackPool;
  }
}

function pickRandomUsername(
  pool: string[],
  attemptedUsers: Set<string>,
  random: () => number,
): string | null {
  const remaining = pool.filter((username) => !attemptedUsers.has(username.toLowerCase()));
  if (remaining.length === 0) return null;
  return remaining[Math.floor(random() * remaining.length)] ?? null;
}

async function fetchRecentLichessGames(
  username: string,
  speeds: RatingSparringSpeed[],
): Promise<string | null> {
  const url = new URL(`https://lichess.org/api/games/user/${encodeURIComponent(username)}`);
  url.searchParams.set("max", String(MAX_GAMES_PER_USERNAME));
  url.searchParams.set("moves", "true");
  url.searchParams.set("tags", "true");
  url.searchParams.set("rated", "true");
  url.searchParams.set("perfType", speeds.join(","));
  url.searchParams.set("clocks", "false");
  url.searchParams.set("evals", "false");
  url.searchParams.set("opening", "true");
  url.searchParams.set("finished", "true");
  url.searchParams.set("ongoing", "false");
  url.searchParams.set("sort", "dateDesc");

  const response = await fetch(url, {
    headers: {
      Accept: "application/x-chess-pgn",
      "User-Agent": "yourline Rating Sparring",
    },
    next: { revalidate: 0 },
    signal: AbortSignal.timeout(LICHESS_REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) return null;
  const pgn = (await response.text()).trim();
  return looksLikePgn(pgn) ? pgn : null;
}

function splitPgnBatch(value: string): string[] {
  const games: string[] = [];
  const current: string[] = [];
  const lines = value.replace(/\r\n/g, "\n").split("\n");

  for (const line of lines) {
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

function parsePgnGame(pgn: string): ParsedPgnGame | null {
  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return null;
  }

  const headers = chess.getHeaders();
  const normalizedHeaders: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "string" && value.trim() && value.trim() !== "?") {
      normalizedHeaders[key] = value.trim();
    }
  }

  return {
    pgn,
    headers: normalizedHeaders,
    plyCount: chess.history().length,
  };
}

function buildRatingSparringSelection(
  game: ParsedPgnGame,
  sampledUsername: string,
  sampledBucket: number,
  requestedSpeeds: RatingSparringSpeed[],
  trainAs: RatingSparringTrainAs,
): RatingSparringSelection | null {
  if (game.plyCount < MIN_GAME_PLIES) return null;
  if (game.headers.Result === "*") return null;
  if (!isStandardLichessVariant(game.headers.Variant)) return null;

  const event = game.headers.Event ?? "";
  if (!event.toLowerCase().includes("rated")) return null;

  const speed = classifySpeed(event, game.headers.TimeControl);
  if (!speed || !requestedSpeeds.includes(speed)) return null;

  const white = game.headers.White ?? "";
  const black = game.headers.Black ?? "";
  const whiteRating = parseRating(game.headers.WhiteElo);
  const blackRating = parseRating(game.headers.BlackElo);
  if (!white || !black || whiteRating === null || blackRating === null) return null;

  const normalizedSampledUsername = sampledUsername.toLowerCase();
  const isWhite = white.toLowerCase() === normalizedSampledUsername;
  const isBlack = black.toLowerCase() === normalizedSampledUsername;
  if (!isWhite && !isBlack) return null;

  const sampledRating = isWhite ? whiteRating : blackRating;

  // Reject games where the sampled player's actual in-game rating has drifted
  // outside the requested bucket range. The bucket is the lower bound; the
  // upper bound is bucket + 99 for all buckets except the max (2500+) which
  // is open-ended. This mirrors the same check in variant-rating-sparring.ts.
  const minBucketRating = sampledBucket;
  const maxBucketRating =
    sampledBucket === RATING_SPARRING_MAX_BUCKET
      ? Number.POSITIVE_INFINITY
      : sampledBucket + 99;
  if (sampledRating < minBucketRating || sampledRating > maxBucketRating) return null;

  const sampledSide = isWhite ? "white" : "black";
  const trainSide = sampledSide;
  if (trainAs !== "either" && trainAs !== trainSide) return null;

  return {
    pgn: game.pgn,
    metadata: {
      sampledUsername,
      sampledBucket,
      sampledRating,
      trainSide,
      speed,
      gameUrl: normalizeLichessGameUrl(game.headers.Site),
      date: normalizeDate(game.headers.Date),
      event: event || null,
      result: game.headers.Result ?? null,
      white,
      black,
      whiteRating,
      blackRating,
    },
  };
}

function classifySpeed(event: string, timeControl: string | undefined): RatingSparringSpeed | null {
  const eventLower = event.toLowerCase();
  if (eventLower.includes("rapid")) return "rapid";
  if (eventLower.includes("blitz")) return "blitz";
  if (eventLower.includes("classical")) return "classical";

  if (!timeControl || timeControl === "-") return null;
  const [baseText, incrementText = "0"] = timeControl.split("+");
  const base = Number.parseInt(baseText, 10);
  const increment = Number.parseInt(incrementText, 10);
  if (!Number.isFinite(base) || !Number.isFinite(increment)) return null;

  const estimatedSeconds = base + increment * 40;
  if (estimatedSeconds < 180) return null;
  if (estimatedSeconds < 480) return "blitz";
  if (estimatedSeconds < 1500) return "rapid";
  return "classical";
}

function parseRating(value: string | undefined): number | null {
  const rating = Number.parseInt(value ?? "", 10);
  return Number.isFinite(rating) ? rating : null;
}

function normalizeLichessGameUrl(value: string | undefined): string | null {
  if (!value) return null;
  return value.startsWith("https://lichess.org/") ? value : null;
}

function normalizeDate(value: string | undefined): string | null {
  if (!value || value === "????.??.??") return null;
  return value;
}
