import {
  canUseClientStorage,
  removeStorageKey,
} from "@/lib/client-storage";
import type { PositionFilters } from "@/lib/position-filters";
import type { FocusRecommendation } from "@/lib/training-focus";
import {
  readSchema,
  registerStorageSchema,
  writeSchema,
  type StorageSchema,
} from "@/lib/storage-registry";

const TRAINING_FOCUS_KEY = "yourline.trainingFocus.v1";

const ALLOWED_FOCUS_DIMENSIONS = new Set([
  "opening_family",
  "era",
  "player_type",
  "move_quality",
]);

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isOptionalBoundRange(
  value: unknown,
): value is { min?: number; max?: number } {
  if (!isRecord(value)) return false;
  const min = value.min;
  const max = value.max;
  if (typeof min !== "undefined" && !isNumber(min)) return false;
  if (typeof max !== "undefined" && !isNumber(max)) return false;
  return true;
}

function isValidFilters(filters: unknown): filters is PositionFilters {
  if (!isRecord(filters)) return false;

  for (const key of Object.keys(filters)) {
    if (!ALLOWED_FILTER_KEYS.has(key)) return false;
  }

  if (typeof filters.phase !== "undefined") {
    if (filters.phase !== "opening" && filters.phase !== "middlegame" && filters.phase !== "endgame") {
      return false;
    }
  }

  if (typeof filters.difficulty !== "undefined" && !isOptionalBoundRange(filters.difficulty)) {
    return false;
  }

  if (typeof filters.year !== "undefined" && !isOptionalBoundRange(filters.year)) {
    return false;
  }

  if (typeof filters.masterNameIn !== "undefined" && !isStringArray(filters.masterNameIn)) {
    return false;
  }

  if (typeof filters.opponentNameIn !== "undefined" && !isStringArray(filters.opponentNameIn)) {
    return false;
  }

  if (
    typeof filters.masterNameContains !== "undefined" &&
    typeof filters.masterNameContains !== "string"
  ) {
    return false;
  }

  if (
    typeof filters.opponentNameContains !== "undefined" &&
    typeof filters.opponentNameContains !== "string"
  ) {
    return false;
  }

  if (
    typeof filters.openingNameContains !== "undefined" &&
    typeof filters.openingNameContains !== "string"
  ) {
    return false;
  }

  if (typeof filters.eventContains !== "undefined" && typeof filters.eventContains !== "string") {
    return false;
  }

  if (typeof filters.tagsOverlap !== "undefined" && !isStringArray(filters.tagsOverlap)) {
    return false;
  }

  return true;
}

function isValidFocusRecommendation(value: unknown): value is FocusRecommendation {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  if (!isNumber(value.createdAt)) return false;
  if (typeof value.label !== "string" || !value.label.trim()) return false;
  if (typeof value.reason !== "string" || !value.reason.trim()) return false;
  if (!isNumber(value.targetCount) || value.targetCount <= 0) return false;
  if (typeof value.dimension !== "string" || !ALLOWED_FOCUS_DIMENSIONS.has(value.dimension)) {
    return false;
  }
  if (typeof value.confidence !== "undefined" && !isNumber(value.confidence)) {
    return false;
  }
  if (typeof value.sampleSize !== "undefined" && !isNumber(value.sampleSize)) {
    return false;
  }
  if (!isValidFilters(value.filters)) return false;

  if (!isRecord(value.source)) return false;
  if (!isNumber(value.source.setAccuracy)) return false;
  if (!isNumber(value.source.completedPuzzles)) return false;

  return true;
}

const trainingFocusSchema: StorageSchema<FocusRecommendation | null> = {
  id: "training_focus",
  key: TRAINING_FOCUS_KEY,
  version: 1,
  fallback: null,
  validate: (value): value is FocusRecommendation | null =>
    value === null || isValidFocusRecommendation(value),
  migrate: (value) => {
    if (value === null) return null;
    if (isValidFocusRecommendation(value)) return value;
    return null;
  },
};

registerStorageSchema(trainingFocusSchema);

function canUseStorage() {
  return canUseClientStorage();
}

export function readTrainingFocus(): FocusRecommendation | null {
  if (!canUseStorage()) return null;
  return readSchema(trainingFocusSchema);
}

export function writeTrainingFocus(recommendation: FocusRecommendation): void {
  if (!canUseStorage()) return;
  writeSchema(trainingFocusSchema, recommendation);
}

export function clearTrainingFocus(): void {
  if (!canUseStorage()) return;
  removeStorageKey(TRAINING_FOCUS_KEY);
}
