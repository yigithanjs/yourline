import {
  BLUNDER_WIN_DROP,
  INACCURACY_WIN_DROP,
  MISTAKE_WIN_DROP,
  type QuickPlayPuzzleRecord,
  type QuickPlaySetSummary,
  type SummaryTier,
} from "@/lib/quick-play-feedback";
import type { PositionPhase, PositionFilters } from "@/lib/position-filters";

export type FocusDimension = "opening_family" | "era" | "player_type" | "move_quality";

export type FocusRecommendation = {
  version: 1;
  createdAt: number;
  dimension: FocusDimension;
  label: string;
  reason: string;
  targetCount: number;
  filters: PositionFilters;
  confidence?: number;
  sampleSize?: number;
  source: {
    setAccuracy: number;
    completedPuzzles: number;
  };
};

export type FocusPositionContext = {
  id: string;
  opening_name?: string | null;
  year?: number | null;
  master_name: string | null;
  phase: PositionPhase;
  difficulty: number | null;
};

export type OpeningFamilySessionStat = {
  slug: string;
  label: string;
  count: number;
  averageAccuracy: number;
};

export type EraSessionStat = {
  slug: string;
  label: string;
  count: number;
  averageAccuracy: number;
};

export type DifficultyBandSessionStat = {
  slug: string;
  label: string;
  min: number;
  max: number;
  count: number;
  averageAccuracy: number;
};

export type FocusHistorySession = {
  createdAt: number;
  setAccuracy: number;
  openingStats: OpeningFamilySessionStat[];
  eraStats?: EraSessionStat[];
  difficultyStats?: DifficultyBandSessionStat[];
};

type FocusCandidate = {
  dimension: FocusDimension;
  label: string;
  sample: number;
  score: number;
  filters: PositionFilters;
  avgAccuracy: number;
  stdDev: number;
};

type BucketAccumulator = {
  dimension: FocusDimension;
  label: string;
  filters: PositionFilters;
  weightTotal: number;
  weightSquaredTotal: number;
  valueWeightedTotal: number;
  valueSquaredWeightedTotal: number;
  tierPenaltyTotal: number;
  worstPenaltyTotal: number;
};

type OpeningFamily = {
  slug: string;
  label: string;
  searchNeedle: string;
  patterns: string[];
};

type EraBucket = {
  slug: string;
  label: string;
  minYear?: number;
  maxYear?: number;
};

type MoveQualityBucket = {
  slug: string;
  label: string;
  difficulty: {
    min: number;
    max: number;
  };
};

type DifficultyBand = {
  slug: string;
  label: string;
  min: number;
  max: number;
};

const MIN_BUCKET_SAMPLE = 8;
const DEFAULT_FOCUS_TARGET_COUNT = 8;
const DEFAULT_FIX_PACK_TARGET_COUNT = 3;
const RECENCY_HALF_LIFE_DAYS = 30;
const PRODUCTIVE_LOW = 60;
const PRODUCTIVE_HIGH = 75;

type PlayerAliasGroup = {
  canonical: string;
  aliases: string[];
};

const PLAYER_ALIAS_GROUPS: PlayerAliasGroup[] = [
  { canonical: "Magnus Carlsen", aliases: ["Carlsen, Magnus", "Carlsen,M"] },
  { canonical: "Viswanathan Anand", aliases: ["Anand, Viswanathan", "Anand,V"] },
  { canonical: "Ian Nepomniachtchi", aliases: ["Nepomniachtchi,I"] },
  { canonical: "Boris Gelfand", aliases: ["Gelfand,B"] },
  { canonical: "Vladimir Kramnik", aliases: ["Kramnik,V"] },
  { canonical: "Fabiano Caruana", aliases: ["Caruana, Fabiano"] },
  { canonical: "Dommaraju Gukesh", aliases: ["Gukesh,D"] },
  { canonical: "Alexander Morozevich", aliases: ["Morozevich,A"] },
  { canonical: "Peter Svidler", aliases: ["Svidler,P"] },
  { canonical: "Levon Aronian", aliases: ["Aronian,L"] },
  { canonical: "Alexander Grischuk", aliases: ["Grischuk,A"] },
  { canonical: "Peter Leko", aliases: ["Leko,P"] },
  { canonical: "Veselin Topalov", aliases: ["Topalov,V"] },
  { canonical: "Ding Liren", aliases: ["Ding Liren"] },
  { canonical: "Paul Morphy", aliases: ["Morphy, Paul"] },
  { canonical: "Wilhelm Steinitz", aliases: ["Steinitz, William"] },
  { canonical: "Emanuel Lasker", aliases: ["Lasker, Emanuel"] },
  { canonical: "Mikhail Chigorin", aliases: ["Chigorin, Mikhail"] },
  { canonical: "Adolf Anderssen", aliases: ["Anderssen, Adolf"] },
];

function normalizePersonKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const OPENING_FAMILIES: OpeningFamily[] = [
  {
    slug: "sicilian",
    label: "Sicilian middlegames",
    searchNeedle: "Sicilian",
    patterns: ["sicilian"],
  },
  {
    slug: "ruy-lopez",
    label: "Ruy Lopez middlegames",
    searchNeedle: "Ruy Lopez",
    patterns: ["ruy lopez", "spanish"],
  },
  {
    slug: "english",
    label: "English middlegames",
    searchNeedle: "English",
    patterns: ["english"],
  },
  {
    slug: "queens-gambit",
    label: "Queen's Gambit middlegames",
    searchNeedle: "QGD",
    patterns: ["queen", "gambit", "qgd", "qga"],
  },
  {
    slug: "indian",
    label: "Indian Defence middlegames",
    searchNeedle: "Indian",
    patterns: ["indian", "nimzo", "king's indian", "queen's indian", "grunfeld"],
  },
];

const ERA_BUCKETS: EraBucket[] = [
  { slug: "romantic-era", label: "Romantic Era", maxYear: 1885 },
  { slug: "classical-era", label: "Classical Era", minYear: 1886, maxYear: 1919 },
  { slug: "hypermodern-era", label: "Hypermodern Era", minYear: 1920, maxYear: 1945 },
  { slug: "post-war-era", label: "Post-war Era", minYear: 1946, maxYear: 1989 },
  { slug: "modern-era", label: "Modern Era", minYear: 1990 },
];

const MOVE_QUALITY_BUCKETS: MoveQualityBucket[] = [
  {
    slug: "blunder-control",
    label: "Blunder control",
    difficulty: { min: 1300, max: 2600 },
  },
  {
    slug: "mistake-control",
    label: "Mistake reduction",
    difficulty: { min: 1100, max: 2300 },
  },
  {
    slug: "inaccuracy-control",
    label: "Inaccuracy cleanup",
    difficulty: { min: 900, max: 2000 },
  },
];

const DIFFICULTY_BANDS: DifficultyBand[] = [
  { slug: "novice", label: "900-1299", min: 900, max: 1299 },
  { slug: "club", label: "1300-1699", min: 1300, max: 1699 },
  { slug: "advanced", label: "1700-2099", min: 1700, max: 2099 },
  { slug: "expert", label: "2100-2600", min: 2100, max: 2600 },
];

const aliasLookup = (() => {
  const map = new Map<string, string>();
  for (const group of PLAYER_ALIAS_GROUPS) {
    map.set(normalizePersonKey(group.canonical), group.canonical);
    for (const alias of group.aliases) {
      map.set(normalizePersonKey(alias), group.canonical);
    }
  }
  return map;
})();

const aliasByCanonical = (() => {
  const map = new Map<string, string[]>();
  for (const group of PLAYER_ALIAS_GROUPS) {
    const values = [group.canonical, ...group.aliases].map((value) => value.trim()).filter(Boolean);
    map.set(group.canonical, values);
  }
  return map;
})();

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function computeWeightedSampleStats(
  entries: Array<{ value: number; weight: number }>,
): { mean: number; stdDev: number; effectiveSample: number } {
  if (!entries.length) {
    return { mean: 0, stdDev: 0, effectiveSample: 0 };
  }
  let weightTotal = 0;
  let weightSquaredTotal = 0;
  let valueWeightedTotal = 0;
  let valueSquaredWeightedTotal = 0;
  for (const entry of entries) {
    if (!Number.isFinite(entry.value)) continue;
    const weight = Math.max(0, entry.weight);
    if (weight <= 0) continue;
    weightTotal += weight;
    weightSquaredTotal += weight * weight;
    valueWeightedTotal += entry.value * weight;
    valueSquaredWeightedTotal += entry.value * entry.value * weight;
  }
  if (weightTotal <= 0 || weightSquaredTotal <= 0) {
    return { mean: 0, stdDev: 0, effectiveSample: 0 };
  }
  const mean = valueWeightedTotal / weightTotal;
  const effectiveSample = (weightTotal * weightTotal) / weightSquaredTotal;
  const weightedCenteredSum = valueSquaredWeightedTotal - mean * mean * weightTotal;
  const unbiasedDenominator = weightTotal - weightSquaredTotal / weightTotal;
  const variance =
    unbiasedDenominator > 0
      ? Math.max(0, weightedCenteredSum / unbiasedDenominator)
      : 0;
  return {
    mean,
    stdDev: Math.sqrt(variance),
    effectiveSample,
  };
}

function toDisplayName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.includes(",")) return trimmed;
  const [last, first] = trimmed
    .split(",", 2)
    .map((part) => part?.trim())
    .filter(Boolean);
  if (!last || !first) return trimmed;
  return `${first} ${last}`.replace(/\s+/g, " ").trim();
}

function tierPenalty(tier: SummaryTier): number {
  if (tier === "significantly_worse") return 18;
  if (tier === "slightly_worse") return 10;
  if (tier === "acceptable") return 5;
  if (tier === "better_than_game") return 2;
  return 0;
}

function worstPenalty(record: QuickPlayPuzzleRecord): number {
  const drop = record.worstMove?.winPercentLoss ?? 0;
  if (drop >= BLUNDER_WIN_DROP) return 10;
  if (drop >= MISTAKE_WIN_DROP) return 6;
  if (drop >= INACCURACY_WIN_DROP) return 3;
  return 0;
}

function classifyOpeningFamily(openingName: string | null | undefined): OpeningFamily | null {
  const source = (openingName ?? "").trim().toLowerCase();
  if (!source) return null;
  for (const family of OPENING_FAMILIES) {
    if (family.patterns.some((pattern) => source.includes(pattern))) {
      return family;
    }
  }
  return null;
}

function classifyEra(year: number | null | undefined): EraBucket | null {
  if (typeof year !== "number" || !Number.isFinite(year)) return null;
  for (const bucket of ERA_BUCKETS) {
    const minOkay = typeof bucket.minYear === "number" ? year >= bucket.minYear : true;
    const maxOkay = typeof bucket.maxYear === "number" ? year <= bucket.maxYear : true;
    if (minOkay && maxOkay) return bucket;
  }
  return null;
}

function canonicalizePlayer(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const canonical = aliasLookup.get(normalizePersonKey(trimmed));
  return canonical ?? trimmed;
}

function classifyMoveQualityBucket(record: QuickPlayPuzzleRecord): MoveQualityBucket | null {
  const drop = record.worstMove?.winPercentLoss ?? 0;
  if (drop >= BLUNDER_WIN_DROP) return MOVE_QUALITY_BUCKETS[0] ?? null;
  if (drop >= MISTAKE_WIN_DROP) return MOVE_QUALITY_BUCKETS[1] ?? null;
  if (drop >= INACCURACY_WIN_DROP) return MOVE_QUALITY_BUCKETS[2] ?? null;
  return null;
}

function classifyDifficultyBand(difficulty: number | null | undefined): DifficultyBand | null {
  if (typeof difficulty !== "number" || !Number.isFinite(difficulty)) return null;
  for (const band of DIFFICULTY_BANDS) {
    if (difficulty >= band.min && difficulty <= band.max) return band;
  }
  return null;
}

function pushSample(
  map: Map<string, BucketAccumulator>,
  key: string,
  seed: Omit<
    BucketAccumulator,
    | "weightTotal"
    | "weightSquaredTotal"
    | "valueWeightedTotal"
    | "valueSquaredWeightedTotal"
    | "tierPenaltyTotal"
    | "worstPenaltyTotal"
  >,
  record: QuickPlayPuzzleRecord,
  weight = 1,
) {
  const normalizedWeight = Math.max(0.1, weight);
  const existing = map.get(key);
  if (existing) {
    existing.weightTotal += normalizedWeight;
    existing.weightSquaredTotal += normalizedWeight * normalizedWeight;
    existing.valueWeightedTotal += record.puzzleAccuracy * normalizedWeight;
    existing.valueSquaredWeightedTotal +=
      record.puzzleAccuracy * record.puzzleAccuracy * normalizedWeight;
    existing.tierPenaltyTotal += tierPenalty(record.tier) * normalizedWeight;
    existing.worstPenaltyTotal += worstPenalty(record) * normalizedWeight;
    return;
  }

  map.set(key, {
    ...seed,
    weightTotal: normalizedWeight,
    weightSquaredTotal: normalizedWeight * normalizedWeight,
    valueWeightedTotal: record.puzzleAccuracy * normalizedWeight,
    valueSquaredWeightedTotal: record.puzzleAccuracy * record.puzzleAccuracy * normalizedWeight,
    tierPenaltyTotal: tierPenalty(record.tier) * normalizedWeight,
    worstPenaltyTotal: worstPenalty(record) * normalizedWeight,
  });
}

function recencyWeight(createdAt: number | undefined): number {
  if (!createdAt || !Number.isFinite(createdAt)) return 1;
  const now = Date.now();
  const daysAgo = Math.max(0, (now - createdAt) / (1000 * 60 * 60 * 24));
  return Math.pow(0.5, daysAgo / RECENCY_HALF_LIFE_DAYS);
}

function applySessionStatBucket({
  map,
  key,
  dimension,
  label,
  filters,
  count,
  averageAccuracy,
  createdAt,
}: {
  map: Map<string, BucketAccumulator>;
  key: string;
  dimension: FocusDimension;
  label: string;
  filters: PositionFilters;
  count: number;
  averageAccuracy: number;
  createdAt: number;
}) {
  if (!Number.isFinite(count) || count <= 0) return;
  if (!Number.isFinite(averageAccuracy)) return;
  const weight = Math.max(0.1, count * recencyWeight(createdAt));
  const fakeRecord: QuickPlayPuzzleRecord = {
    positionId: key,
    puzzleIndex: 0,
    tier: "acceptable",
    puzzleAccuracy: averageAccuracy,
    startCp: null,
    endCp: null,
    gapVsMasterCp: null,
  };
  pushSample(
    map,
    key,
    {
      dimension,
      label,
      filters,
    },
    fakeRecord,
    weight,
  );
}

function toCandidate(bucket: BucketAccumulator): FocusCandidate {
  const totalWeight = Math.max(0.1, bucket.weightTotal);
  const avgAccuracy = bucket.valueWeightedTotal / totalWeight;
  const effectiveSample =
    bucket.weightSquaredTotal > 0
      ? (totalWeight * totalWeight) / bucket.weightSquaredTotal
      : 0;
  const sample = Math.max(0.1, effectiveSample);
  const avgTierPenalty = bucket.tierPenaltyTotal / totalWeight;
  const avgWorstPenalty = bucket.worstPenaltyTotal / totalWeight;
  const score = (100 - avgAccuracy) + avgTierPenalty + avgWorstPenalty;
  const weightedCenteredSum = bucket.valueSquaredWeightedTotal - avgAccuracy * avgAccuracy * totalWeight;
  const unbiasedDenominator = totalWeight - bucket.weightSquaredTotal / totalWeight;
  const variance = unbiasedDenominator > 0 ? Math.max(0, weightedCenteredSum / unbiasedDenominator) : 0;

  return {
    dimension: bucket.dimension,
    label: bucket.label,
    sample,
    score,
    filters: bucket.filters,
    avgAccuracy,
    stdDev: Math.sqrt(variance),
  };
}

function compareCandidates(a: FocusCandidate, b: FocusCandidate): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.sample !== b.sample) return b.sample - a.sample;
  return a.label.localeCompare(b.label);
}

function buildReason(candidate: FocusCandidate): string {
  return `Weighted trend in ${candidate.label}: ${round1(candidate.avgAccuracy)}% over ~${Math.max(1, Math.round(candidate.sample))} samples.`;
}

function fallbackAliasesForCanonical(canonical: string): string[] {
  const aliases = aliasByCanonical.get(canonical);
  if (aliases?.length) return aliases;
  return [canonical];
}

function mergeDifficultyRange(
  filters: PositionFilters,
  target: { min: number; max: number } | null,
): PositionFilters {
  if (!target) return filters;
  const current = filters.difficulty;
  if (!current) {
    return { ...filters, difficulty: target };
  }
  const min = Math.max(current.min ?? target.min, target.min);
  const max = Math.min(current.max ?? target.max, target.max);
  if (max < min) return filters;
  return {
    ...filters,
    difficulty: { min, max },
  };
}

function resolveProductiveDifficultyBand({
  positions,
  puzzleRecords,
  recentSessions,
}: {
  positions: FocusPositionContext[];
  puzzleRecords: QuickPlayPuzzleRecord[];
  recentSessions: FocusHistorySession[];
}): { min: number; max: number } | null {
  const positionByPuzzleIndex = new Map<number, FocusPositionContext>();
  positions.forEach((position, idx) => {
    positionByPuzzleIndex.set(idx + 1, position);
  });
  const buckets = new Map<string, { total: number; weight: number; band: DifficultyBand }>();

  for (const record of puzzleRecords) {
    const position = positionByPuzzleIndex.get(record.puzzleIndex);
    const band = classifyDifficultyBand(position?.difficulty ?? null);
    if (!band) continue;
    const current = buckets.get(band.slug) ?? { total: 0, weight: 0, band };
    current.total += record.puzzleAccuracy;
    current.weight += 1;
    buckets.set(band.slug, current);
  }

  for (const session of recentSessions) {
    const weight = recencyWeight(session.createdAt);
    for (const stat of session.difficultyStats ?? []) {
      const band = DIFFICULTY_BANDS.find((entry) => entry.slug === stat.slug);
      if (!band) continue;
      const current = buckets.get(band.slug) ?? { total: 0, weight: 0, band };
      const weightedSample = Math.max(0.1, stat.count * weight);
      current.total += stat.averageAccuracy * weightedSample;
      current.weight += weightedSample;
      buckets.set(band.slug, current);
    }
  }

  const summaries = [...buckets.values()]
    .filter((entry) => entry.weight >= MIN_BUCKET_SAMPLE)
    .map((entry) => ({
      band: entry.band,
      accuracy: entry.total / entry.weight,
      weight: entry.weight,
    }));
  if (!summaries.length) return null;

  const productive = summaries
    .filter((entry) => entry.accuracy >= PRODUCTIVE_LOW && entry.accuracy <= PRODUCTIVE_HIGH)
    .sort((a, b) => b.weight - a.weight);
  if (productive[0]) {
    return { min: productive[0].band.min, max: productive[0].band.max };
  }

  const fallback = [...summaries].sort((a, b) => {
    const aDistance = Math.abs(a.accuracy - 67.5);
    const bDistance = Math.abs(b.accuracy - 67.5);
    if (aDistance !== bDistance) return aDistance - bDistance;
    return b.weight - a.weight;
  })[0];
  if (!fallback) return null;
  return { min: fallback.band.min, max: fallback.band.max };
}

export function deriveFocusRecommendation({
  positions,
  puzzleRecords,
  setSummary,
  recentSessions = [],
}: {
  positions: FocusPositionContext[];
  puzzleRecords: QuickPlayPuzzleRecord[];
  setSummary: QuickPlaySetSummary;
  recentSessions?: FocusHistorySession[];
}): FocusRecommendation | null {
  if (!puzzleRecords.length) return null;

  const positionByPuzzleIndex = new Map<number, FocusPositionContext>();
  positions.forEach((position, idx) => {
    positionByPuzzleIndex.set(idx + 1, position);
  });

  const buckets = new Map<string, BucketAccumulator>();

  for (const record of puzzleRecords) {
    const position = positionByPuzzleIndex.get(record.puzzleIndex);
    if (!position) continue;

    const openingFamily = classifyOpeningFamily(position.opening_name);
    if (openingFamily) {
      pushSample(
        buckets,
        `opening:${openingFamily.slug}`,
        {
          dimension: "opening_family",
          label: openingFamily.label,
          filters: {
            phase: "middlegame",
            openingNameContains: openingFamily.searchNeedle,
          },
        },
        record,
      );
    }

    const era = classifyEra(position.year);
    if (era) {
      pushSample(
        buckets,
        `era:${era.slug}`,
        {
          dimension: "era",
          label: `${era.label} positions`,
          filters: {
            phase: "middlegame",
            year: {
              min: era.minYear,
              max: era.maxYear,
            },
          },
        },
        record,
      );
    }

    const canonicalPlayer = canonicalizePlayer(position.master_name);
    if (canonicalPlayer) {
      pushSample(
        buckets,
        `player:${canonicalPlayer}`,
        {
          dimension: "player_type",
          label: `${toDisplayName(canonicalPlayer)} games`,
          filters: {
            phase: "middlegame",
            masterNameIn: fallbackAliasesForCanonical(canonicalPlayer),
          },
        },
        record,
      );
    }

    const moveQuality = classifyMoveQualityBucket(record);
    if (moveQuality) {
      pushSample(
        buckets,
        `move_quality:${moveQuality.slug}`,
        {
          dimension: "move_quality",
          label: moveQuality.label,
          filters: {
            phase: "middlegame",
            difficulty: moveQuality.difficulty,
          },
        },
        record,
      );
    }
  }

  for (const session of recentSessions) {
    for (const stat of session.openingStats ?? []) {
      const family = OPENING_FAMILIES.find((entry) => entry.slug === stat.slug);
      if (!family) continue;
      applySessionStatBucket({
        map: buckets,
        key: `opening:${family.slug}`,
        dimension: "opening_family",
        label: family.label,
        filters: {
          phase: "middlegame",
          openingNameContains: family.searchNeedle,
        },
        count: stat.count,
        averageAccuracy: stat.averageAccuracy,
        createdAt: session.createdAt,
      });
    }

    for (const stat of session.eraStats ?? []) {
      const era = ERA_BUCKETS.find((entry) => entry.slug === stat.slug);
      if (!era) continue;
      applySessionStatBucket({
        map: buckets,
        key: `era:${era.slug}`,
        dimension: "era",
        label: `${era.label} positions`,
        filters: {
          phase: "middlegame",
          year: {
            min: era.minYear,
            max: era.maxYear,
          },
        },
        count: stat.count,
        averageAccuracy: stat.averageAccuracy,
        createdAt: session.createdAt,
      });
    }
  }

  const candidates = [...buckets.values()]
    .map(toCandidate)
    .filter((bucket) => bucket.sample >= MIN_BUCKET_SAMPLE)
    .sort(compareCandidates);

  const selected = candidates[0];
  const resolved = selected ?? null;
  if (!resolved) return null;
  const productiveDifficulty = resolveProductiveDifficultyBand({
    positions,
    puzzleRecords,
    recentSessions,
  });
  const confidenceFromSample = clamp((resolved.sample / MIN_BUCKET_SAMPLE) * 65, 0, 65);
  const variancePenalty = clamp((resolved.stdDev / 24) * 35, 0, 35);
  const confidence = round1(clamp(confidenceFromSample + (35 - variancePenalty), 0, 100));
  const filters = mergeDifficultyRange(resolved.filters, productiveDifficulty);

  return {
    version: 1,
    createdAt: Date.now(),
    dimension: resolved.dimension,
    label: resolved.label,
    reason: buildReason(resolved),
    targetCount: DEFAULT_FOCUS_TARGET_COUNT,
    filters,
    confidence,
    sampleSize: Math.max(1, Math.round(resolved.sample)),
    source: {
      setAccuracy: setSummary.setAccuracy,
      completedPuzzles: setSummary.completedPuzzles,
    },
  };
}

export function toFixPackRecommendation(base: FocusRecommendation): FocusRecommendation {
  const difficulty = base.filters.difficulty;
  const rawMin = difficulty && typeof difficulty.min === "number" ? Math.max(0, difficulty.min + 100) : 1200;
  const rawMax = difficulty && typeof difficulty.max === "number" ? Math.max(1300, difficulty.max - 50) : 2600;
  const tightenedDifficulty = rawMax < rawMin
    ? { min: rawMin, max: rawMin }
    : { min: rawMin, max: rawMax };

  return {
    ...base,
    createdAt: Date.now(),
    targetCount: DEFAULT_FIX_PACK_TARGET_COUNT,
    reason: `Fix pack on ${base.label}: short corrective repetition from recent misses.`,
    filters: {
      ...base.filters,
      difficulty: tightenedDifficulty,
    },
    confidence: base.confidence,
    sampleSize: base.sampleSize,
  };
}

export function buildOpeningFamilyFocusRecommendation(
  familySlug: string,
  source?: { setAccuracy?: number; completedPuzzles?: number },
): FocusRecommendation | null {
  const family = OPENING_FAMILIES.find((entry) => entry.slug === familySlug);
  if (!family) return null;

  return {
    version: 1,
    createdAt: Date.now(),
    dimension: "opening_family",
    label: family.label,
    reason: `Opening drill: ${family.label}.`,
    targetCount: DEFAULT_FOCUS_TARGET_COUNT,
    filters: {
      phase: "middlegame",
      openingNameContains: family.searchNeedle,
    },
    source: {
      setAccuracy: source?.setAccuracy ?? 0,
      completedPuzzles: source?.completedPuzzles ?? 0,
    },
  };
}

export function computeOpeningFamilySessionStats({
  positions,
  puzzleRecords,
}: {
  positions: FocusPositionContext[];
  puzzleRecords: QuickPlayPuzzleRecord[];
}): OpeningFamilySessionStat[] {
  if (!puzzleRecords.length) return [];

  const positionByPuzzleIndex = new Map<number, FocusPositionContext>();
  positions.forEach((position, idx) => {
    positionByPuzzleIndex.set(idx + 1, position);
  });

  const map = new Map<string, { label: string; totalAccuracy: number; count: number }>();

  for (const record of puzzleRecords) {
    const position = positionByPuzzleIndex.get(record.puzzleIndex);
    if (!position) continue;
    const family = classifyOpeningFamily(position.opening_name);
    if (!family) continue;

    const existing = map.get(family.slug);
    if (existing) {
      existing.totalAccuracy += record.puzzleAccuracy;
      existing.count += 1;
      continue;
    }

    map.set(family.slug, {
      label: family.label,
      totalAccuracy: record.puzzleAccuracy,
      count: 1,
    });
  }

  return [...map.entries()]
    .map(([slug, value]) => ({
      slug,
      label: value.label,
      count: value.count,
      averageAccuracy: round1(value.totalAccuracy / value.count),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function computeEraSessionStats({
  positions,
  puzzleRecords,
}: {
  positions: FocusPositionContext[];
  puzzleRecords: QuickPlayPuzzleRecord[];
}): EraSessionStat[] {
  if (!puzzleRecords.length) return [];

  const positionByPuzzleIndex = new Map<number, FocusPositionContext>();
  positions.forEach((position, idx) => {
    positionByPuzzleIndex.set(idx + 1, position);
  });

  const map = new Map<string, { label: string; totalAccuracy: number; count: number }>();

  for (const record of puzzleRecords) {
    const position = positionByPuzzleIndex.get(record.puzzleIndex);
    const era = classifyEra(position?.year ?? null);
    if (!era) continue;

    const existing = map.get(era.slug);
    if (existing) {
      existing.totalAccuracy += record.puzzleAccuracy;
      existing.count += 1;
      continue;
    }
    map.set(era.slug, {
      label: era.label,
      totalAccuracy: record.puzzleAccuracy,
      count: 1,
    });
  }

  return [...map.entries()]
    .map(([slug, value]) => ({
      slug,
      label: value.label,
      count: value.count,
      averageAccuracy: round1(value.totalAccuracy / value.count),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function computeDifficultyBandSessionStats({
  positions,
  puzzleRecords,
}: {
  positions: FocusPositionContext[];
  puzzleRecords: QuickPlayPuzzleRecord[];
}): DifficultyBandSessionStat[] {
  if (!puzzleRecords.length) return [];
  const positionByPuzzleIndex = new Map<number, FocusPositionContext>();
  positions.forEach((position, idx) => {
    positionByPuzzleIndex.set(idx + 1, position);
  });

  const map = new Map<string, { band: DifficultyBand; totalAccuracy: number; count: number }>();

  for (const record of puzzleRecords) {
    const position = positionByPuzzleIndex.get(record.puzzleIndex);
    const band = classifyDifficultyBand(position?.difficulty ?? null);
    if (!band) continue;

    const existing = map.get(band.slug);
    if (existing) {
      existing.totalAccuracy += record.puzzleAccuracy;
      existing.count += 1;
      continue;
    }
    map.set(band.slug, {
      band,
      totalAccuracy: record.puzzleAccuracy,
      count: 1,
    });
  }

  return [...map.values()]
    .map((entry) => ({
      slug: entry.band.slug,
      label: entry.band.label,
      min: entry.band.min,
      max: entry.band.max,
      count: entry.count,
      averageAccuracy: round1(entry.totalAccuracy / entry.count),
    }))
    .sort((a, b) => a.min - b.min);
}

