import type { PositionRow } from "@/lib/position-row";
import type { PositionFilters, PositionPhase } from "@/lib/position-filters";
import { POSITION_GAMEPLAY_COLUMNS, POSITION_ID_COLUMNS } from "@/lib/position-projections";
import type { createClient } from "@/lib/supabase/server";
import { validateFen } from "@/lib/fen-validation";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export function createPositionsGameplayQuery(supabase: SupabaseServerClient) {
  return supabase.from("positions").select(POSITION_GAMEPLAY_COLUMNS);
}

export function createPositionsIdQuery(
  supabase: SupabaseServerClient,
  options?: { count?: "exact" | "planned" | "estimated"; head?: boolean },
) {
  return supabase.from("positions").select(POSITION_ID_COLUMNS, options);
}

type PositionsQuery = ReturnType<typeof createPositionsGameplayQuery>;

export type PositionFilterQuery = {
  eq(column: string, value: string | number): PositionFilterQuery;
  gte(column: string, value: number): PositionFilterQuery;
  lte(column: string, value: number): PositionFilterQuery;
  in(column: string, values: string[]): PositionFilterQuery;
  ilike(column: string, pattern: string): PositionFilterQuery;
  overlaps(column: string, values: string[]): PositionFilterQuery;
};

const ALLOWED_FILTER_KEYS = new Set([
  "phase",
  "difficulty",
  "year",
  "masterNameIn",
  "opponentNameIn",
  "masterNameContains",
  "opponentNameContains",
  "openingNameContains",
  "eventContains",
  "tagsOverlap",
]);

const ALLOWED_PHASES = new Set<PositionPhase>(["opening", "middlegame", "endgame"]);

function assertAllowedFilterShape(filters: PositionFilters) {
  for (const key of Object.keys(filters)) {
    if (!ALLOWED_FILTER_KEYS.has(key)) {
      throw new Error(`Unsupported position filter key: ${key}`);
    }
  }
}

function escapeForIlike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function normalizeContainsFilter(value: string | undefined) {
  const normalized = value?.trim();
  if (!normalized) return null;
  return `%${escapeForIlike(normalized)}%`;
}

function clampNumericFilter(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeDifficultyBound(value: number | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return clampNumericFilter(value, 0, 4000);
}

function normalizeYearBound(value: number | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.trunc(clampNumericFilter(value, 1400, 2100));
}

function normalizeTags(tags: string[] | undefined) {
  if (!tags?.length) return [];
  return tags.map((tag) => tag.trim()).filter((tag) => tag.length > 0);
}

function normalizeNameList(values: string[] | undefined) {
  if (!values?.length) return [];
  return values.map((value) => value.trim()).filter((value) => value.length > 0);
}

export function applyPositionFiltersToQuery<TQuery extends PositionFilterQuery>(
  query: TQuery,
  filters: PositionFilters,
): TQuery {
  assertAllowedFilterShape(filters);

  let next: PositionFilterQuery = query;

  if (filters.phase) {
    if (!ALLOWED_PHASES.has(filters.phase)) {
      throw new Error(`Unsupported phase filter: ${filters.phase}`);
    }
    next = next.eq("phase", filters.phase);
  }

  const minDifficulty = normalizeDifficultyBound(filters.difficulty?.min);
  if (minDifficulty !== null) {
    next = next.gte("difficulty", minDifficulty);
  }

  const maxDifficulty = normalizeDifficultyBound(filters.difficulty?.max);
  if (maxDifficulty !== null) {
    next = next.lte("difficulty", maxDifficulty);
  }

  const minYear = normalizeYearBound(filters.year?.min);
  if (minYear !== null) {
    next = next.gte("year", minYear);
  }

  const maxYear = normalizeYearBound(filters.year?.max);
  if (maxYear !== null) {
    next = next.lte("year", maxYear);
  }

  const masterNames = normalizeNameList(filters.masterNameIn);
  if (masterNames.length > 0) {
    next = next.in("master_name", masterNames);
  }

  const opponentNames = normalizeNameList(filters.opponentNameIn);
  if (opponentNames.length > 0) {
    next = next.in("opponent_name", opponentNames);
  }

  const masterNamePattern = normalizeContainsFilter(filters.masterNameContains);
  if (masterNamePattern) {
    next = next.ilike("master_name", masterNamePattern);
  }

  const opponentNamePattern = normalizeContainsFilter(filters.opponentNameContains);
  if (opponentNamePattern) {
    next = next.ilike("opponent_name", opponentNamePattern);
  }

  const openingNamePattern = normalizeContainsFilter(filters.openingNameContains);
  if (openingNamePattern) {
    next = next.ilike("opening_name", openingNamePattern);
  }

  const eventPattern = normalizeContainsFilter(filters.eventContains);
  if (eventPattern) {
    next = next.ilike("event", eventPattern);
  }

  const tags = normalizeTags(filters.tagsOverlap);
  if (tags.length > 0) {
    next = next.overlaps("tags", tags);
  }

  return next as TQuery;
}

export function buildPositionQuery(
  supabase: SupabaseServerClient,
  filters: PositionFilters,
): PositionsQuery {
  const query = createPositionsGameplayQuery(supabase);
  return applyPositionFiltersToQuery(query, filters);
}

export function normalizePositions(rows: PositionRow[] | null | undefined): PositionRow[] {
  if (!rows?.length) return [];
  const valid: PositionRow[] = [];
  for (const row of rows) {
    const parsed = validateFen(row.fen);
    if (!parsed.ok) continue;
    valid.push({ ...row, fen: parsed.value });
  }
  return valid;
}
