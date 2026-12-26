import {
  canUseClientStorage,
  removeStorageKey,
} from "@/lib/client-storage";
import {
  readSchema,
  registerStorageSchema,
  writeSchema,
  type StorageSchema,
} from "@/lib/storage-registry";
import type {
  DifficultyBandSessionStat,
  EraSessionStat,
  FocusDimension,
  OpeningFamilySessionStat,
} from "@/lib/training-focus";

const TRAINING_SESSIONS_KEY = "yourline.trainingSessions.v1";
const TRAINING_SESSION_TOTAL_KEY = "yourline.trainingSessionTotal.v1";
const MAX_STORED_SESSIONS = 20;

export type TrainingSessionMode = "quick_play" | "set" | "focus" | "guess_the_move";

export type PositionFingerprintSessionStat = {
  slug: string;
  label: string;
  count: number;
  averageAccuracy: number;
};

export type SessionTimingStats = {
  sampleCount: number;
  averageThinkTimeMs: number;
  fastMoveRate: number;
  slowMoveRate: number;
  fastMistakeRate: number;
};

export type SessionQueueCleanupStats = {
  attempted: number;
  removed: number;
  kept: number;
};

export type TrainingSessionEntry = {
  scoreVersion?: 2;
  id: string;
  createdAt: number;
  mode: TrainingSessionMode;
  setId: string | null;
  setTitle: string | null;
  setAccuracy: number;
  completedPuzzles: number;
  topCriticalCount: number;
  focus: {
    dimension: FocusDimension;
    label: string;
  } | null;
  openingStats: OpeningFamilySessionStat[];
  eraStats?: EraSessionStat[];
  difficultyStats?: DifficultyBandSessionStat[];
  fingerprintStats?: PositionFingerprintSessionStat[];
  timingStats?: SessionTimingStats | null;
  queueCleanup?: SessionQueueCleanupStats;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return isNumber(value) && value >= 0 && Math.floor(value) === value;
}

function isMode(value: unknown): value is TrainingSessionMode {
  return value === "quick_play" || value === "set" || value === "focus" || value === "guess_the_move";
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isOpeningFamilySessionStat(value: unknown): value is OpeningFamilySessionStat {
  if (!isRecord(value)) return false;
  if (!isString(value.slug) || !value.slug.trim()) return false;
  if (!isString(value.label) || !value.label.trim()) return false;
  if (!isNumber(value.count) || value.count <= 0) return false;
  if (!isNumber(value.averageAccuracy)) return false;
  return true;
}

function isEraSessionStat(value: unknown): value is EraSessionStat {
  if (!isRecord(value)) return false;
  if (!isString(value.slug) || !value.slug.trim()) return false;
  if (!isString(value.label) || !value.label.trim()) return false;
  if (!isNumber(value.count) || value.count <= 0) return false;
  if (!isNumber(value.averageAccuracy)) return false;
  return true;
}

function isDifficultyBandSessionStat(value: unknown): value is DifficultyBandSessionStat {
  if (!isRecord(value)) return false;
  if (!isString(value.slug) || !value.slug.trim()) return false;
  if (!isString(value.label) || !value.label.trim()) return false;
  if (!isNumber(value.min) || !isNumber(value.max)) return false;
  if (!isNumber(value.count) || value.count <= 0) return false;
  if (!isNumber(value.averageAccuracy)) return false;
  return true;
}

function isPositionFingerprintSessionStat(value: unknown): value is PositionFingerprintSessionStat {
  if (!isRecord(value)) return false;
  if (!isString(value.slug) || !value.slug.trim()) return false;
  if (!isString(value.label) || !value.label.trim()) return false;
  if (!isNumber(value.count) || value.count <= 0) return false;
  if (!isNumber(value.averageAccuracy)) return false;
  return true;
}

function isSessionTimingStats(value: unknown): value is SessionTimingStats {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  if (!isNumber(value.sampleCount) || value.sampleCount < 0) return false;
  if (!isNumber(value.averageThinkTimeMs) || value.averageThinkTimeMs < 0) return false;
  if (!isNumber(value.fastMoveRate) || value.fastMoveRate < 0 || value.fastMoveRate > 100) return false;
  if (!isNumber(value.slowMoveRate) || value.slowMoveRate < 0 || value.slowMoveRate > 100) return false;
  if (!isNumber(value.fastMistakeRate) || value.fastMistakeRate < 0 || value.fastMistakeRate > 100) return false;
  return true;
}

function isSessionQueueCleanupStats(value: unknown): value is SessionQueueCleanupStats {
  if (!isRecord(value)) return false;
  if (!isNumber(value.attempted) || value.attempted < 0) return false;
  if (!isNumber(value.removed) || value.removed < 0) return false;
  if (!isNumber(value.kept) || value.kept < 0) return false;
  if (Math.round(value.attempted) !== value.attempted) return false;
  if (Math.round(value.removed) !== value.removed) return false;
  if (Math.round(value.kept) !== value.kept) return false;
  if (value.removed + value.kept !== value.attempted) return false;
  return true;
}

function isFocusMeta(value: unknown): value is { dimension: FocusDimension; label: string } {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  if (
    value.dimension !== "opening_family" &&
    value.dimension !== "era" &&
    value.dimension !== "player_type" &&
    value.dimension !== "move_quality"
  ) {
    return false;
  }
  if (!isString(value.label) || !value.label.trim()) return false;
  return true;
}

function isSessionEntry(value: unknown): value is TrainingSessionEntry {
  if (!isRecord(value)) return false;
  if (!isString(value.id) || !value.id.trim()) return false;
  if (!isNumber(value.createdAt)) return false;
  if (!isMode(value.mode)) return false;

  if (value.setId !== null && typeof value.setId !== "undefined" && !isString(value.setId)) {
    return false;
  }

  if (value.setTitle !== null && typeof value.setTitle !== "undefined" && !isString(value.setTitle)) {
    return false;
  }

  if (!isNumber(value.setAccuracy)) return false;
  if (!isNumber(value.completedPuzzles)) return false;
  if (!isNumber(value.topCriticalCount)) return false;
  if (!isFocusMeta(value.focus)) return false;

  if (!Array.isArray(value.openingStats) || !value.openingStats.every(isOpeningFamilySessionStat)) {
    return false;
  }

  if (
    typeof value.eraStats !== "undefined" &&
    (!Array.isArray(value.eraStats) || !value.eraStats.every(isEraSessionStat))
  ) {
    return false;
  }

  if (
    typeof value.difficultyStats !== "undefined" &&
    (!Array.isArray(value.difficultyStats) || !value.difficultyStats.every(isDifficultyBandSessionStat))
  ) {
    return false;
  }

  if (
    typeof value.fingerprintStats !== "undefined" &&
    (!Array.isArray(value.fingerprintStats) ||
      !value.fingerprintStats.every(isPositionFingerprintSessionStat))
  ) {
    return false;
  }

  if (typeof value.timingStats !== "undefined" && !isSessionTimingStats(value.timingStats)) {
    return false;
  }

  if (
    typeof value.queueCleanup !== "undefined" &&
    !isSessionQueueCleanupStats(value.queueCleanup)
  ) {
    return false;
  }

  return true;
}

function isSessionEntryArray(value: unknown): value is TrainingSessionEntry[] {
  return Array.isArray(value) && value.every(isSessionEntry);
}

const trainingSessionsSchema: StorageSchema<TrainingSessionEntry[]> = {
  id: "training_sessions",
  key: TRAINING_SESSIONS_KEY,
  version: 1,
  fallback: [],
  validate: isSessionEntryArray,
  migrate: (value) => {
    if (!Array.isArray(value)) return null;
    const normalized = value.filter(isSessionEntry);
    return normalized;
  },
};

registerStorageSchema(trainingSessionsSchema);

const trainingSessionTotalSchema: StorageSchema<number> = {
  id: "training_session_total",
  key: TRAINING_SESSION_TOTAL_KEY,
  version: 1,
  fallback: 0,
  validate: isNonNegativeInteger,
  migrate: (value) => (isNonNegativeInteger(value) ? value : 0),
};

registerStorageSchema(trainingSessionTotalSchema);

function canUseStorage() {
  return canUseClientStorage();
}

export function readTrainingSessions(): TrainingSessionEntry[] {
  if (!canUseStorage()) return [];
  const normalized = readSchema(trainingSessionsSchema);

  return normalized.sort((a, b) => b.createdAt - a.createdAt);
}

export function writeTrainingSessions(sessions: TrainingSessionEntry[]): void {
  if (!canUseStorage()) return;
  const normalized = sessions
    .filter(isSessionEntry)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_STORED_SESSIONS);
  writeSchema(trainingSessionsSchema, normalized);

  // Keep lifetime counters monotonic even though the session list is capped.
  const existingTotal = readTrainingSessionTotal();
  if (existingTotal < normalized.length) {
    writeTrainingSessionTotal(normalized.length);
  }
}

export function readTrainingSessionTotal(): number {
  if (!canUseStorage()) return 0;
  return readSchema(trainingSessionTotalSchema);
}

function writeTrainingSessionTotal(total: number): void {
  if (!canUseStorage()) return;
  const normalized = isNonNegativeInteger(total) ? total : 0;
  writeSchema(trainingSessionTotalSchema, normalized);
}

export function ensureTrainingSessionTotalAtLeast(minimumTotal: number): void {
  if (!canUseStorage()) return;
  const safeMinimum = isNonNegativeInteger(minimumTotal) ? minimumTotal : 0;
  const currentTotal = readTrainingSessionTotal();
  if (currentTotal >= safeMinimum) return;
  writeTrainingSessionTotal(safeMinimum);
}

function mergeSessions(
  primary: TrainingSessionEntry[],
  secondary: TrainingSessionEntry[],
): TrainingSessionEntry[] {
  const mergedById = new Map<string, TrainingSessionEntry>();

  for (const entry of [...primary, ...secondary]) {
    if (!isSessionEntry(entry)) continue;
    const existing = mergedById.get(entry.id);
    if (!existing || entry.createdAt >= existing.createdAt) {
      mergedById.set(entry.id, entry);
    }
  }

  return [...mergedById.values()]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_STORED_SESSIONS);
}

function hasSameSessionOrder(
  first: TrainingSessionEntry[],
  second: TrainingSessionEntry[],
): boolean {
  if (first.length !== second.length) return false;
  for (let i = 0; i < first.length; i += 1) {
    if (first[i]?.id !== second[i]?.id) return false;
  }
  return true;
}

export function appendTrainingSession(session: TrainingSessionEntry): void {
  if (!canUseStorage()) return;
  const existing = readTrainingSessions();
  const alreadyExists = existing.some((entry) => entry.id === session.id);
  const baselineTotal = readTrainingSessionTotal();
  const nextTotal = Math.max(baselineTotal, existing.length) + (alreadyExists ? 0 : 1);
  const next = mergeSessions([session], existing);
  writeTrainingSessions(next);
  if (!alreadyExists && readTrainingSessionTotal() < nextTotal) {
    writeTrainingSessionTotal(nextTotal);
  }

  // Reconcile once against latest storage snapshot to reduce cross-tab lost updates.
  const latest = readTrainingSessions();
  const reconciled = mergeSessions(next, latest);
  if (!hasSameSessionOrder(latest, reconciled)) {
    writeTrainingSessions(reconciled);
  }
}

export function clearTrainingSessions(): void {
  if (!canUseStorage()) return;
  removeStorageKey(TRAINING_SESSIONS_KEY);
  removeStorageKey(TRAINING_SESSION_TOTAL_KEY);
}
