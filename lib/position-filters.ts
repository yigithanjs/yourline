export type PositionPhase = "opening" | "middlegame" | "endgame";

export type PositionFilters = {
  phase?: PositionPhase;
  difficulty?: {
    min?: number;
    max?: number;
  };
  year?: {
    min?: number;
    max?: number;
  };
  masterNameIn?: string[];
  opponentNameIn?: string[];
  masterNameContains?: string;
  opponentNameContains?: string;
  openingNameContains?: string;
  eventContains?: string;
  tagsOverlap?: string[];
};

const POSITION_FILTER_KEYS = new Set([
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
const POSITION_PHASES = new Set<PositionPhase>(["opening", "middlegame", "endgame"]);
const MAX_FILTER_LIST_ITEMS = 50;
const MAX_TAG_FILTER_ITEMS = 20;
const MAX_FILTER_TEXT_LENGTH = 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseNumericRange(value: unknown): { min?: number; max?: number } | null {
  if (!isRecord(value)) return null;
  if (Object.keys(value).some((key) => key !== "min" && key !== "max")) return null;

  const range: { min?: number; max?: number } = {};
  if (value.min !== undefined) {
    if (typeof value.min !== "number" || !Number.isFinite(value.min)) return null;
    range.min = value.min;
  }
  if (value.max !== undefined) {
    if (typeof value.max !== "number" || !Number.isFinite(value.max)) return null;
    range.max = value.max;
  }
  if (range.min !== undefined && range.max !== undefined && range.min > range.max) {
    return null;
  }
  return range;
}

function parseText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  if (!normalized || normalized.length > MAX_FILTER_TEXT_LENGTH) return null;
  return normalized;
}

function parseTextList(value: unknown, maxItems: number): string[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  const normalized: string[] = [];
  for (const item of value) {
    const text = parseText(item);
    if (!text) return null;
    normalized.push(text);
  }
  return [...new Set(normalized)];
}

export function parsePositionFilters(value: unknown): PositionFilters | null {
  if (!isRecord(value)) return null;
  if (Object.keys(value).some((key) => !POSITION_FILTER_KEYS.has(key))) return null;

  const filters: PositionFilters = {};
  if (value.phase !== undefined) {
    if (typeof value.phase !== "string" || !POSITION_PHASES.has(value.phase as PositionPhase)) {
      return null;
    }
    filters.phase = value.phase as PositionPhase;
  }

  if (value.difficulty !== undefined) {
    const difficulty = parseNumericRange(value.difficulty);
    if (!difficulty) return null;
    filters.difficulty = difficulty;
  }
  if (value.year !== undefined) {
    const year = parseNumericRange(value.year);
    if (!year) return null;
    filters.year = year;
  }

  const listFields = ["masterNameIn", "opponentNameIn"] as const;
  for (const field of listFields) {
    if (value[field] === undefined) continue;
    const parsed = parseTextList(value[field], MAX_FILTER_LIST_ITEMS);
    if (!parsed) return null;
    filters[field] = parsed;
  }

  const textFields = [
    "masterNameContains",
    "opponentNameContains",
    "openingNameContains",
    "eventContains",
  ] as const;
  for (const field of textFields) {
    if (value[field] === undefined) continue;
    const parsed = parseText(value[field]);
    if (!parsed) return null;
    filters[field] = parsed;
  }

  if (value.tagsOverlap !== undefined) {
    const tags = parseTextList(value.tagsOverlap, MAX_TAG_FILTER_ITEMS);
    if (!tags) return null;
    filters.tagsOverlap = tags;
  }

  return filters;
}
