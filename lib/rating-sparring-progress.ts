import type { SummaryTier } from "@/lib/quick-play-feedback";

const RATING_SPARRING_PROGRESS_KEY = "yourline.ratingSparringProgress.v1";
export const RATING_SPARRING_FIRST_GOAL = 10;
export const RATING_SPARRING_BUCKETS = Array.from(
  { length: 19 },
  (_, index) => 700 + index * 100,
);
const RATING_SPARRING_GOALS = [
  10,
  25,
  50,
  75,
  100,
  150,
  200,
  300,
  500,
  750,
  1000,
  1500,
  2000,
  3000,
  5000,
] as const;
const RATING_SPARRING_OUTPLAY_MARGIN = 2;

export type RatingSparringResultRecord = {
  userAccuracy: number;
  originalAccuracy: number | null;
  tier: SummaryTier;
};

export type RatingSparringProgressEntry = {
  bucket: number;
  outplayed: number;
  attempts: number;
  updatedAt: number;
};

export type RatingSparringRecordResult = RatingSparringProgressEntry & {
  outplayedDelta: number;
  attemptsDelta: number;
};

type StoredProgress = Record<string, RatingSparringProgressEntry>;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function normalizeRatingSparringBucket(rating: number): number {
  const bucket = Math.floor(rating / 100) * 100;
  return Math.max(700, Math.min(2500, bucket));
}

export function createEmptyRatingSparringProgress(
  bucket: number,
): RatingSparringProgressEntry {
  return {
    bucket,
    outplayed: 0,
    attempts: 0,
    updatedAt: 0,
  };
}

function readProgressMap(): StoredProgress {
  if (!canUseStorage()) return {};
  try {
    const raw = window.localStorage.getItem(RATING_SPARRING_PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!isRecord(parsed)) return {};
    const next: StoredProgress = {};
    Object.entries(parsed).forEach(([key, value]) => {
      if (!isRecord(value)) return;
      const bucket = Number(value.bucket);
      const outplayed = Number(value.outplayed);
      const attempts = Number(value.attempts);
      const updatedAt = Number(value.updatedAt);
      if (
        !Number.isFinite(bucket) ||
        !Number.isFinite(outplayed) ||
        !Number.isFinite(attempts) ||
        !Number.isFinite(updatedAt)
      ) {
        return;
      }
      next[key] = {
        bucket,
        outplayed: Math.max(0, Math.floor(outplayed)),
        attempts: Math.max(0, Math.floor(attempts)),
        updatedAt,
      };
    });
    return next;
  } catch {
    return {};
  }
}

function writeProgressMap(value: StoredProgress): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(RATING_SPARRING_PROGRESS_KEY, JSON.stringify(value));
  } catch {
    // Best-effort local progress.
  }
}

export function readRatingSparringProgress(bucket: number): RatingSparringProgressEntry {
  const key = String(bucket);
  return readProgressMap()[key] ?? createEmptyRatingSparringProgress(bucket);
}

export function readAllRatingSparringProgress(): RatingSparringProgressEntry[] {
  return Object.values(readProgressMap()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function resolveRatingSparringGoal(outplayed: number): number {
  const safeOutplayed = Math.max(0, Math.floor(outplayed));
  const nextGoal = RATING_SPARRING_GOALS.find((goal) => safeOutplayed < goal);
  if (nextGoal) return nextGoal;
  return Math.ceil((safeOutplayed + 1) / 1000) * 1000;
}

export function countRatingSparringOutplayedRecords(
  records: RatingSparringResultRecord[],
): number {
  return records.filter(isRatingSparringOutplayedRecord).length;
}

export function isRatingSparringOutplayedRecord(record: RatingSparringResultRecord): boolean {
  if (!Number.isFinite(record.userAccuracy)) return false;
  if (record.originalAccuracy !== null && Number.isFinite(record.originalAccuracy)) {
    return record.userAccuracy >= record.originalAccuracy + RATING_SPARRING_OUTPLAY_MARGIN;
  }
  return record.tier === "exact_match" || record.tier === "better_than_game";
}

export function mergeRatingSparringProgressEntries(
  entries: RatingSparringProgressEntry[],
): RatingSparringProgressEntry[] {
  const map = readProgressMap();
  entries.forEach((entry) => {
    if (!RATING_SPARRING_BUCKETS.includes(entry.bucket)) return;
    const key = String(entry.bucket);
    const current = map[key] ?? createEmptyRatingSparringProgress(entry.bucket);
    map[key] = {
      bucket: entry.bucket,
      outplayed: Math.max(current.outplayed, Math.max(0, Math.floor(entry.outplayed))),
      attempts: Math.max(current.attempts, Math.max(0, Math.floor(entry.attempts))),
      updatedAt: Math.max(current.updatedAt, entry.updatedAt),
    };
  });
  writeProgressMap(map);
  return readAllRatingSparringProgress();
}

export function recordRatingSparringResult(params: {
  sampledRating: number;
  records: RatingSparringResultRecord[];
}): RatingSparringRecordResult {
  const bucket = normalizeRatingSparringBucket(params.sampledRating);
  const outplayedCount = countRatingSparringOutplayedRecords(params.records);
  const map = readProgressMap();
  const current = map[String(bucket)] ?? createEmptyRatingSparringProgress(bucket);
  const next: RatingSparringProgressEntry = {
    bucket,
    outplayed: current.outplayed + outplayedCount,
    attempts: current.attempts + params.records.length,
    updatedAt: Date.now(),
  };
  map[String(bucket)] = next;
  writeProgressMap(map);
  return {
    ...next,
    outplayedDelta: outplayedCount,
    attemptsDelta: params.records.length,
  };
}
