import { canUseClientStorage, removeStorageKey } from "@/lib/client-storage";
import {
  readSchema,
  registerStorageSchema,
  writeSchema,
  type StorageSchema,
} from "@/lib/storage-registry";
import {
  DAILY_QUEST_IDS,
  LEGACY_DAILY_QUEST_ID_ALIASES,
  dayKeyToTimestamp,
  getCompletedQuestIdsForSession,
  retentionCutoffTimestamp,
  toLocalDayKey,
  type DailyQuestId,
} from "@/lib/daily-quests";
import type { TrainingSessionEntry } from "@/lib/training-session-storage";

const DAILY_QUEST_HISTORY_KEY = "yourline.dailyQuestHistory.v1";
const MAX_STORED_DAYS = 365;

const DAILY_QUEST_ID_SET = new Set<DailyQuestId>(DAILY_QUEST_IDS);

export type DailyQuestDayEntry = {
  dayKey: string;
  completedQuestIds: DailyQuestId[];
  allCompleted: boolean;
  updatedAt: number;
};

export type DailyQuestHistory = {
  days: Record<string, DailyQuestDayEntry>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isDailyQuestId(value: unknown): value is DailyQuestId {
  return typeof value === "string" && DAILY_QUEST_ID_SET.has(value as DailyQuestId);
}

function normalizeQuestId(value: unknown): DailyQuestId | null {
  if (isDailyQuestId(value)) return value;
  if (typeof value !== "string") return null;
  return LEGACY_DAILY_QUEST_ID_ALIASES[value] ?? null;
}

function normalizeQuestIds(value: unknown): DailyQuestId[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<DailyQuestId>();
  for (const item of value) {
    const normalized = normalizeQuestId(item);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return DAILY_QUEST_IDS.filter((id) => unique.has(id));
}

function normalizeDayEntry(dayKey: string, value: unknown): DailyQuestDayEntry | null {
  if (!isRecord(value)) return null;
  const normalizedIds = normalizeQuestIds(value.completedQuestIds);
  const allCompleted = DAILY_QUEST_IDS.every((id) => normalizedIds.includes(id));
  const updatedAt = isFiniteNumber(value.updatedAt) && value.updatedAt > 0
    ? value.updatedAt
    : Date.now();

  return {
    dayKey,
    completedQuestIds: normalizedIds,
    allCompleted,
    updatedAt,
  };
}

function normalizeHistory(value: unknown): DailyQuestHistory {
  if (!isRecord(value) || !isRecord(value.days)) {
    return { days: {} };
  }
  const normalizedDays: Record<string, DailyQuestDayEntry> = {};
  for (const [dayKey, dayEntry] of Object.entries(value.days)) {
    const normalized = normalizeDayEntry(dayKey, dayEntry);
    if (!normalized) continue;
    if (dayKeyToTimestamp(dayKey) === null) continue;
    normalizedDays[dayKey] = normalized;
  }
  return { days: normalizedDays };
}

function pruneHistory(history: DailyQuestHistory, now = Date.now()): DailyQuestHistory {
  const cutoff = retentionCutoffTimestamp(MAX_STORED_DAYS, now);
  const prunedDays: Record<string, DailyQuestDayEntry> = {};
  for (const [dayKey, dayEntry] of Object.entries(history.days)) {
    const timestamp = dayKeyToTimestamp(dayKey);
    if (timestamp === null || timestamp < cutoff) continue;
    prunedDays[dayKey] = dayEntry;
  }
  return { days: prunedDays };
}

function normalizeAndPruneHistory(value: unknown, now = Date.now()): DailyQuestHistory {
  return pruneHistory(normalizeHistory(value), now);
}

function isDailyQuestDayEntry(value: unknown): value is DailyQuestDayEntry {
  if (!isRecord(value)) return false;
  if (typeof value.dayKey !== "string" || dayKeyToTimestamp(value.dayKey) === null) return false;
  if (!Array.isArray(value.completedQuestIds)) return false;
  const normalizedIds = normalizeQuestIds(value.completedQuestIds);
  if (normalizedIds.length !== value.completedQuestIds.length) return false;
  if (typeof value.allCompleted !== "boolean") return false;
  const expectedAllCompleted = DAILY_QUEST_IDS.every((id) => normalizedIds.includes(id));
  if (value.allCompleted !== expectedAllCompleted) return false;
  if (!isFiniteNumber(value.updatedAt) || value.updatedAt <= 0) return false;
  return true;
}

function isDailyQuestHistory(value: unknown): value is DailyQuestHistory {
  if (!isRecord(value) || !isRecord(value.days)) return false;
  for (const [dayKey, dayEntry] of Object.entries(value.days)) {
    if (dayKeyToTimestamp(dayKey) === null) return false;
    if (!isDailyQuestDayEntry(dayEntry)) return false;
    if (dayEntry.dayKey !== dayKey) return false;
  }
  return true;
}

const dailyQuestHistorySchema: StorageSchema<DailyQuestHistory> = {
  id: "daily_quest_history",
  key: DAILY_QUEST_HISTORY_KEY,
  version: 1,
  fallback: { days: {} },
  validate: isDailyQuestHistory,
  migrate: (value) => normalizeAndPruneHistory(value),
};

registerStorageSchema(dailyQuestHistorySchema);

function canUseStorage(): boolean {
  return canUseClientStorage();
}

function hasHistoryChanged(
  before: DailyQuestHistory,
  after: DailyQuestHistory,
): boolean {
  const beforeKeys = Object.keys(before.days).sort();
  const afterKeys = Object.keys(after.days).sort();
  if (beforeKeys.length !== afterKeys.length) return true;
  for (let i = 0; i < beforeKeys.length; i += 1) {
    const beforeKey = beforeKeys[i];
    const afterKey = afterKeys[i];
    if (beforeKey !== afterKey) return true;

    const beforeEntry = before.days[beforeKey];
    const afterEntry = after.days[afterKey];
    if (!beforeEntry || !afterEntry) return true;
    if (beforeEntry.allCompleted !== afterEntry.allCompleted) return true;
    if (beforeEntry.updatedAt !== afterEntry.updatedAt) return true;
    if (beforeEntry.completedQuestIds.length !== afterEntry.completedQuestIds.length) return true;
    for (let j = 0; j < beforeEntry.completedQuestIds.length; j += 1) {
      if (beforeEntry.completedQuestIds[j] !== afterEntry.completedQuestIds[j]) return true;
    }
  }
  return false;
}

export function readDailyQuestHistory(): DailyQuestHistory {
  if (!canUseStorage()) return { days: {} };
  const loaded = readSchema(dailyQuestHistorySchema);
  const normalized = normalizeAndPruneHistory(loaded);
  if (hasHistoryChanged(loaded, normalized)) {
    writeSchema(dailyQuestHistorySchema, normalized);
  }
  return normalized;
}

export function writeDailyQuestHistory(history: DailyQuestHistory): void {
  if (!canUseStorage()) return;
  const normalized = normalizeAndPruneHistory(history);
  writeSchema(dailyQuestHistorySchema, normalized);
}

export function recordDailyQuestSession(session: TrainingSessionEntry): DailyQuestHistory {
  const existing = readDailyQuestHistory();
  const completedQuestIds = getCompletedQuestIdsForSession(session);
  if (!completedQuestIds.length) return existing;

  const dayKey = toLocalDayKey(session.createdAt);
  const dayEntry = existing.days[dayKey];
  const merged = new Set<DailyQuestId>(dayEntry?.completedQuestIds ?? []);
  for (const questId of completedQuestIds) {
    merged.add(questId);
  }
  const normalizedIds = DAILY_QUEST_IDS.filter((questId) => merged.has(questId));
  const allCompleted = DAILY_QUEST_IDS.every((questId) => normalizedIds.includes(questId));
  const nextHistory = normalizeAndPruneHistory({
    days: {
      ...existing.days,
      [dayKey]: {
        dayKey,
        completedQuestIds: normalizedIds,
        allCompleted,
        updatedAt: Date.now(),
      },
    },
  });

  writeDailyQuestHistory(nextHistory);
  return nextHistory;
}

export function clearDailyQuestHistory(): void {
  if (!canUseStorage()) return;
  removeStorageKey(DAILY_QUEST_HISTORY_KEY);
}
