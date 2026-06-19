import "server-only";

import { unstable_cache } from "next/cache";
import type { PositionRow } from "@/lib/position-row";
import { resolveOrderedExactItemsById } from "@/lib/exact-id-set";
import type { PositionFilters } from "@/lib/position-filters";
import {
  applyPositionFiltersToQuery,
  normalizePositions,
  type PositionFilterQuery,
} from "@/lib/position-query";
import { POSITION_GAMEPLAY_COLUMNS, POSITION_ID_COLUMNS } from "@/lib/position-projections";
import { createPositionDataClient } from "@/lib/supabase/position-data";

const LESSON_WINDOW_MIN = 60;
const LESSON_WINDOW_MAX = 260;
const LESSON_WINDOW_MULTIPLIER = 14;
const QUICK_PLAY_WINDOW_MIN = 96;
const QUICK_PLAY_WINDOW_MAX = 340;
const QUICK_PLAY_WINDOW_MULTIPLIER = 18;
const POOL_FETCH_BATCH_SIZE = 32;

function hashSeed(input: string): number {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(index);
    hash |= 0;
  }
  return (hash >>> 0) || 1;
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  let state = seed || 1;
  const next = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967295;
  };

  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(next() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
  }
  return shuffled;
}

function computeWindowStart(total: number, windowSize: number, seed: number): number {
  if (total <= windowSize) return 0;
  const maxStart = total - windowSize;
  return seed % (maxStart + 1);
}

function computeWindowSize(
  targetCount: number,
  minWindow: number,
  maxWindow: number,
  multiplier: number,
): number {
  const scaled = Math.max(targetCount * multiplier, minWindow);
  return Math.min(scaled, maxWindow);
}

function toUtcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function normalizeFiltersForCache(filters: PositionFilters): PositionFilters {
  const normalized: PositionFilters = { ...filters };
  if (filters.masterNameIn) {
    normalized.masterNameIn = [...filters.masterNameIn].map((value) => value.trim()).sort();
  }
  if (filters.opponentNameIn) {
    normalized.opponentNameIn = [...filters.opponentNameIn].map((value) => value.trim()).sort();
  }
  if (filters.tagsOverlap) {
    normalized.tagsOverlap = [...filters.tagsOverlap].map((value) => value.trim()).sort();
  }
  return normalized;
}

function serializeFiltersForCache(filters: PositionFilters): string {
  return JSON.stringify(normalizeFiltersForCache(filters));
}

function buildLessonFilterCandidates(filters: PositionFilters): PositionFilters[] {
  const candidates: PositionFilters[] = [filters];

  if (filters.masterNameContains) {
    candidates.push({ masterNameContains: filters.masterNameContains });
  }
  if (filters.opponentNameContains) {
    candidates.push({ opponentNameContains: filters.opponentNameContains });
  }
  if (filters.eventContains) {
    candidates.push({ eventContains: filters.eventContains });
  }
  if (filters.openingNameContains) {
    candidates.push({ openingNameContains: filters.openingNameContains });
  }
  if (filters.masterNameIn?.length) {
    candidates.push({ masterNameIn: filters.masterNameIn });
  }
  if (filters.opponentNameIn?.length) {
    candidates.push({ opponentNameIn: filters.opponentNameIn });
  }

  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    const key = serializeFiltersForCache(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function fetchPositionsByOrderedIds(ids: string[]): Promise<PositionRow[]> {
  if (ids.length === 0) return [];
  const supabase = await createPositionDataClient();
  const selected: PositionRow[] = [];
  const seen = new Set<string>();

  for (let offset = 0; offset < ids.length; offset += POOL_FETCH_BATCH_SIZE) {
    const batchIds = ids.slice(offset, offset + POOL_FETCH_BATCH_SIZE);
    const { data, error } = await supabase
      .from("positions")
      .select(POSITION_GAMEPLAY_COLUMNS)
      .in("id", batchIds);
    if (error) {
      throw new Error(error.message);
    }

    const normalized = normalizePositions(data as unknown as PositionRow[] | null | undefined);
    const byId = new Map(normalized.map((position) => [position.id, position]));
    for (const id of batchIds) {
      const position = byId.get(id);
      if (!position || seen.has(position.id)) continue;
      selected.push(position);
      seen.add(position.id);
    }
  }

  return selected;
}

export function resolveExactPositionSet(ids: string[], positions: PositionRow[]): PositionRow[] {
  return resolveOrderedExactItemsById(ids, positions);
}

export async function getExactPositionsByIds(ids: string[]): Promise<PositionRow[]> {
  const requestedIds = ids
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  if (requestedIds.length === 0) return [];

  const positions = await fetchPositionsByOrderedIds(requestedIds);
  return resolveExactPositionSet(requestedIds, positions);
}

async function fetchLessonPool(params: {
  lessonId: string;
  filters: PositionFilters;
  targetCount: number;
  dayKey: string;
}): Promise<PositionRow[]> {
  const supabase = await createPositionDataClient();
  let activeFilters = params.filters;
  let total = 0;

  for (const candidateFilters of buildLessonFilterCandidates(params.filters)) {
    const countBaseQuery = supabase
      .from("positions")
      .select(POSITION_ID_COLUMNS, { count: "exact", head: true });
    const countQuery = applyPositionFiltersToQuery(
      countBaseQuery as unknown as PositionFilterQuery,
      candidateFilters,
    ) as unknown as typeof countBaseQuery;
    const { count, error: countError } = await countQuery;
    if (countError) {
      throw new Error(countError.message);
    }
    if ((count ?? 0) > 0) {
      activeFilters = candidateFilters;
      total = count ?? 0;
      break;
    }
  }

  if (total <= 0) return [];

  const daySeed = hashSeed(`${params.lessonId}:${params.dayKey}`);
  const windowSize = Math.min(
    total,
    computeWindowSize(
      params.targetCount,
      LESSON_WINDOW_MIN,
      LESSON_WINDOW_MAX,
      LESSON_WINDOW_MULTIPLIER,
    ),
  );
  const start = computeWindowStart(total, windowSize, daySeed);
  const end = start + windowSize - 1;

  const idBaseQuery = supabase.from("positions").select(POSITION_ID_COLUMNS);
  const idQuery = applyPositionFiltersToQuery(
    idBaseQuery as unknown as PositionFilterQuery,
    activeFilters,
  ) as unknown as typeof idBaseQuery;
  const { data: idRows, error: idError } = await idQuery
    .order("id", { ascending: true })
    .range(start, end);
  if (idError) {
    throw new Error(idError.message);
  }

  const candidateIds = ((idRows as { id: string }[] | null | undefined) ?? [])
    .map((row) => row.id)
    .filter((id) => typeof id === "string" && id.length > 0);
  if (candidateIds.length === 0) return [];

  const shuffledIds = seededShuffle(candidateIds, daySeed ^ 0x9e3779b9);
  const poolCap = Math.min(shuffledIds.length, Math.max(params.targetCount * 10, 72));
  return fetchPositionsByOrderedIds(shuffledIds.slice(0, poolCap));
}

const fetchCachedQuickPlayPool = unstable_cache(
  async (dayKey: string, targetCount: number): Promise<PositionRow[]> => {
    const supabase = await createPositionDataClient();
    const { count, error: countError } = await supabase
      .from("positions")
      .select(POSITION_ID_COLUMNS, { count: "exact", head: true });
    if (countError) {
      throw new Error(countError.message);
    }

    const total = count ?? 0;
    if (total <= 0) return [];

    const daySeed = hashSeed(`daily-set:${dayKey}`);
    const windowSize = Math.min(
      total,
      computeWindowSize(
        targetCount,
        QUICK_PLAY_WINDOW_MIN,
        QUICK_PLAY_WINDOW_MAX,
        QUICK_PLAY_WINDOW_MULTIPLIER,
      ),
    );
    const start = computeWindowStart(total, windowSize, daySeed);
    const end = start + windowSize - 1;

    const { data: idRows, error: idError } = await supabase
      .from("positions")
      .select(POSITION_ID_COLUMNS)
      .order("id", { ascending: true })
      .range(start, end);
    if (idError) {
      throw new Error(idError.message);
    }

    const candidateIds = ((idRows as { id: string }[] | null | undefined) ?? [])
      .map((row) => row.id)
      .filter((id) => typeof id === "string" && id.length > 0);
    if (candidateIds.length === 0) return [];

    const shuffledIds = seededShuffle(candidateIds, daySeed ^ 0x85ebca6b);
    const poolCap = Math.min(shuffledIds.length, Math.max(targetCount * 14, 96));
    return fetchPositionsByOrderedIds(shuffledIds.slice(0, poolCap));
  },
  ["daily-set-position-pool-v2"],
  { revalidate: 60 * 60 * 24, tags: ["positions"] },
);

export async function getCachedLessonPositionPool(params: {
  lessonId: string;
  filters: PositionFilters;
  targetCount: number;
  now: number;
}): Promise<PositionRow[]> {
  const dayKey = toUtcDayKey(params.now);
  return fetchLessonPool({ ...params, dayKey });
}

export async function getCachedQuickPlayPositionPool(params: {
  targetCount: number;
  now: number;
}): Promise<PositionRow[]> {
  const dayKey = toUtcDayKey(params.now);
  return fetchCachedQuickPlayPool(dayKey, params.targetCount);
}

export function pickPersonalizedPositionsFromPool(params: {
  pool: PositionRow[];
  targetCount: number;
  seedKey: string;
}): PositionRow[] {
  if (params.targetCount <= 0 || params.pool.length === 0) return [];
  const shuffled = seededShuffle(params.pool, hashSeed(params.seedKey));
  return shuffled.slice(0, params.targetCount);
}

export function pickRotatingPositionsFromPool(params: {
  pool: PositionRow[];
  targetCount: number;
  seedKey: string;
  cycle: number;
}): PositionRow[] {
  const { pool, targetCount, seedKey } = params;
  if (targetCount <= 0 || pool.length === 0) return [];
  const shuffled = seededShuffle(pool, hashSeed(seedKey));
  if (shuffled.length <= targetCount) {
    return shuffled.slice(0, targetCount);
  }

  const normalizedCycle = Number.isFinite(params.cycle) ? Math.max(0, Math.floor(params.cycle)) : 0;
  const start = (normalizedCycle * targetCount) % shuffled.length;
  const selected: PositionRow[] = [];
  for (let index = 0; index < targetCount; index += 1) {
    const item = shuffled[(start + index) % shuffled.length];
    if (!item) continue;
    selected.push(item);
  }
  return selected;
}
