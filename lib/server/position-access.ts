import "server-only";

import type { PositionFilters } from "@/lib/position-filters";
import {
  POSITION_GAMEPLAY_COLUMNS,
  POSITION_GUESS_THE_MOVE_COLUMNS,
  POSITION_REVEAL_COLUMNS,
} from "@/lib/position-projections";
import {
  applyPositionFiltersToQuery,
  normalizePositions,
  type PositionFilterQuery,
} from "@/lib/position-query";
import type { PositionRow } from "@/lib/position-row";
import type { PositionRevealContextRow } from "@/lib/position-api-types";
import { createPositionDataClient } from "@/lib/supabase/position-data";

const ADAPTIVE_WINDOW_MIN = 72;
const ADAPTIVE_WINDOW_MAX = 260;
const ADAPTIVE_FETCH_BATCH_SIZE = 24;
const POSITION_ID_COLUMNS = "id";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

function computeAdaptiveWindowSize(targetCount: number): number {
  const scaled = Math.max(targetCount * 16, ADAPTIVE_WINDOW_MIN);
  return Math.min(scaled, ADAPTIVE_WINDOW_MAX);
}

function normalizeTargetCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(50, Math.trunc(value)));
}

function normalizeSeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.trunc(value) || 1;
}

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export async function fetchServerPositionsByFilters(params: {
  filters: PositionFilters;
  targetCount: number;
  seed: number;
}, options: {
  includeFullGamePgn?: boolean;
} = {}): Promise<PositionRow[]> {
  const targetCount = normalizeTargetCount(params.targetCount);
  if (targetCount <= 0) return [];

  const seed = normalizeSeed(params.seed);
  const supabase = await createPositionDataClient();

  const countBaseQuery = supabase
    .from("positions")
    .select(POSITION_ID_COLUMNS, { count: "exact", head: true });
  const countQuery = applyPositionFiltersToQuery(
    countBaseQuery as unknown as PositionFilterQuery,
    params.filters,
  ) as unknown as typeof countBaseQuery;

  const { count, error: countError } = await countQuery;
  if (countError) {
    throw new Error(countError.message);
  }

  const total = count ?? 0;
  if (total <= 0) return [];

  const windowSize = Math.min(total, computeAdaptiveWindowSize(targetCount));
  const start = computeWindowStart(total, windowSize, seed);
  const end = start + windowSize - 1;

  const idBaseQuery = supabase.from("positions").select(POSITION_ID_COLUMNS);
  const idQuery = applyPositionFiltersToQuery(
    idBaseQuery as unknown as PositionFilterQuery,
    params.filters,
  ) as unknown as typeof idBaseQuery;

  const { data: idRows, error: idError } = await idQuery
    .order("id", { ascending: true })
    .range(start, end);
  if (idError) {
    throw new Error(idError.message);
  }

  const ids = ((idRows as { id: string }[] | null | undefined) ?? [])
    .map((row) => row.id)
    .filter((id) => typeof id === "string" && id.length > 0);
  if (ids.length === 0) return [];

  const shuffledIds = seededShuffle(ids, seed ^ 0x9e3779b9);
  const cap = Math.min(shuffledIds.length, Math.max(targetCount * 7, 56));
  return fetchServerPositionsByOrderedIds(shuffledIds.slice(0, cap), options);
}

export async function fetchServerPositionsByOrderedIds(
  ids: string[],
  options: { includeFullGamePgn?: boolean } = {},
): Promise<PositionRow[]> {
  const requestedIds = ids
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && isUuid(id))
    .slice(0, 100);
  if (requestedIds.length === 0) return [];

  const supabase = await createPositionDataClient();
  const selected: PositionRow[] = [];
  const seenIds = new Set<string>();

  for (let offset = 0; offset < requestedIds.length; offset += ADAPTIVE_FETCH_BATCH_SIZE) {
    const batchIds = requestedIds.slice(offset, offset + ADAPTIVE_FETCH_BATCH_SIZE);
    const { data, error } = await supabase
      .from("positions")
      .select(
        options.includeFullGamePgn
          ? POSITION_GUESS_THE_MOVE_COLUMNS
          : POSITION_GAMEPLAY_COLUMNS,
      )
      .in("id", batchIds);
    if (error) {
      throw new Error(error.message);
    }

    const normalized = normalizePositions(data as unknown as PositionRow[] | null | undefined);
    const byId = new Map(normalized.map((position) => [position.id, position]));
    for (const id of batchIds) {
      const position = byId.get(id);
      if (!position || seenIds.has(position.id)) continue;
      selected.push(position);
      seenIds.add(position.id);
    }
  }

  return selected;
}

export async function fetchServerPositionRevealContext(
  positionId: string,
): Promise<PositionRevealContextRow | null> {
  const normalizedId = positionId.trim();
  if (!isUuid(normalizedId)) return null;

  const supabase = await createPositionDataClient();
  const { data, error } = await supabase
    .from("positions")
    .select(POSITION_REVEAL_COLUMNS)
    .eq("id", normalizedId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  if (!data) return null;

  const row = data as Partial<PositionRevealContextRow>;
  return {
    id: normalizedId,
    full_game_pgn:
      typeof row.full_game_pgn === "string" && row.full_game_pgn.trim().length > 0
        ? row.full_game_pgn
        : null,
    event: typeof row.event === "string" ? row.event : null,
    year:
      typeof row.year === "number" && Number.isFinite(row.year)
        ? Math.trunc(row.year)
        : null,
    result: typeof row.result === "string" ? row.result : null,
    master_name: typeof row.master_name === "string" ? row.master_name : null,
    opponent_name: typeof row.opponent_name === "string" ? row.opponent_name : null,
    position_context:
      typeof row.position_context === "string" ? row.position_context : null,
    conclusion: typeof row.conclusion === "string" ? row.conclusion : null,
  };
}
