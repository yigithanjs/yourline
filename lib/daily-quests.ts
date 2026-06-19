import type { TrainingSessionEntry } from "@/lib/training-session-storage";

const DAY_MS = 86_400_000;
export const DAILY_QUEST_IDS = [
  "complete_any_training_session",
] as const;

export type DailyQuestId = (typeof DAILY_QUEST_IDS)[number];
export const LEGACY_DAILY_QUEST_ID_ALIASES: Record<string, DailyQuestId> = {
  complete_training_path_lesson: "complete_any_training_session",
  earn_1_star_any_session: "complete_any_training_session",
  earn_2_star_session: "complete_any_training_session",
  finish_session_80_accuracy: "complete_any_training_session",
};

type DailyQuestDefinition = {
  id: DailyQuestId;
  title: string;
  target: number;
};

export type DailyQuestProgressItem = DailyQuestDefinition & {
  current: number;
  completed: boolean;
};

export type DailyQuestProgress = {
  quests: DailyQuestProgressItem[];
  allCompletedToday: boolean;
};

export type DailyQuestHistoryLike = {
  days: Record<string, { allCompleted: boolean; completedQuestIds?: DailyQuestId[] }>;
};

export type DailyQuestSummary = DailyQuestProgress & {
  streakDays: number;
  streakSubtitle: string;
};

const DAILY_QUEST_DEFINITIONS: DailyQuestDefinition[] = [
  {
    id: "complete_any_training_session",
    title: "Complete 1 training session",
    target: 1,
  },
];

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

function parseDayKey(dayKey: string): Date | null {
  const match = dayKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

function hasCompletedPuzzles(session: TrainingSessionEntry): boolean {
  return Number.isFinite(session.completedPuzzles) && session.completedPuzzles >= 1;
}

export function startOfLocalDayMs(timestampMs: number): number {
  const date = new Date(timestampMs);
  if (!Number.isFinite(date.getTime())) return 0;
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function toLocalDayKey(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (!Number.isFinite(date.getTime())) return "1970-01-01";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function previousDayKey(dayKey: string): string {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return "1970-01-01";
  parsed.setDate(parsed.getDate() - 1);
  return toLocalDayKey(parsed.getTime());
}

export function isTrainingPathLessonSession(session: TrainingSessionEntry): boolean {
  if (!hasCompletedPuzzles(session)) return false;
  const setId = session.setId?.trim().toLowerCase() ?? "";
  return setId.startsWith("lesson:") || setId.startsWith("tp-");
}

export function isCleanupSession(session: TrainingSessionEntry): boolean {
  if (!hasCompletedPuzzles(session)) return false;
  const setId = session.setId?.trim().toLowerCase() ?? "";
  return (
    setId === "srs-review" ||
    setId === "srs-review-active" ||
    setId === "srs-review-fixed"
  );
}

export function getCompletedQuestIdsForSession(
  session: TrainingSessionEntry,
): DailyQuestId[] {
  const completed: DailyQuestId[] = [];
  if (hasCompletedPuzzles(session)) {
    completed.push("complete_any_training_session");
  }
  return completed;
}

function normalizeDailyQuestId(questId: string): DailyQuestId | null {
  if ((DAILY_QUEST_IDS as readonly string[]).includes(questId)) {
    return questId as DailyQuestId;
  }
  return LEGACY_DAILY_QUEST_ID_ALIASES[questId] ?? null;
}

function mergeQuestIds(
  fromSessions: Set<DailyQuestId>,
  fromHistory: DailyQuestId[] | undefined,
): Set<DailyQuestId> {
  const merged = new Set<DailyQuestId>(fromSessions);
  for (const questId of fromHistory ?? []) {
    const normalizedQuestId = normalizeDailyQuestId(questId);
    if (normalizedQuestId) {
      merged.add(normalizedQuestId);
    }
  }
  return merged;
}

export function getDailyQuestProgressFromSessions(
  sessions: TrainingSessionEntry[],
  now = Date.now(),
): DailyQuestProgress {
  const todayKey = toLocalDayKey(now);
  const completedQuestIds = new Set<DailyQuestId>();

  for (const session of sessions) {
    if (toLocalDayKey(session.createdAt) !== todayKey) continue;
    for (const questId of getCompletedQuestIdsForSession(session)) {
      completedQuestIds.add(questId);
    }
  }

  const quests = DAILY_QUEST_DEFINITIONS.map((quest) => {
    const current = completedQuestIds.has(quest.id) ? 1 : 0;
    return {
      ...quest,
      current,
      completed: current >= quest.target,
    };
  });

  return {
    quests,
    allCompletedToday: quests.every((quest) => quest.completed),
  };
}

export function getQuestStreakDays(params: {
  todayAllCompleted: boolean;
  history: DailyQuestHistoryLike | null | undefined;
  now?: number;
}): number {
  const now = params.now ?? Date.now();
  const todayKey = toLocalDayKey(now);
  const historyDays = params.history?.days ?? {};
  const anchorKey = params.todayAllCompleted ? todayKey : previousDayKey(todayKey);

  const isCompletedDay = (dayKey: string): boolean => {
    if (dayKey === todayKey && params.todayAllCompleted) return true;
    return historyDays[dayKey]?.allCompleted === true;
  };

  let streak = 0;
  let cursor = anchorKey;

  for (let i = 0; i < 4000; i += 1) {
    if (!isCompletedDay(cursor)) break;
    streak += 1;
    cursor = previousDayKey(cursor);
  }

  return streak;
}

function resolveStreakSubtitle(params: {
  streakDays: number;
  allCompletedToday: boolean;
}): string {
  if (params.streakDays <= 0) {
    if (params.allCompletedToday) {
      return "Great start. Come back tomorrow to build your streak.";
    }
    return "Complete today's training session to start your streak.";
  }
  if (params.allCompletedToday) {
    return `${params.streakDays}-day streak active.`;
  }
  return `Complete today's training session to keep your ${params.streakDays}-day streak.`;
}

export function getDailyQuestSummary(params: {
  sessions: TrainingSessionEntry[];
  history: DailyQuestHistoryLike | null | undefined;
  now?: number;
}): DailyQuestSummary {
  const now = params.now ?? Date.now();
  const todayKey = toLocalDayKey(now);
  const progressFromSessions = getDailyQuestProgressFromSessions(params.sessions, now);
  const todayHistoryIds = params.history?.days?.[todayKey]?.completedQuestIds;
  const todayCompletedIdsFromSessions = new Set<DailyQuestId>(
    progressFromSessions.quests
      .filter((quest) => quest.completed)
      .map((quest) => quest.id),
  );
  const mergedTodayCompletedIds = mergeQuestIds(
    todayCompletedIdsFromSessions,
    todayHistoryIds,
  );

  const quests = DAILY_QUEST_DEFINITIONS.map((quest) => {
    const current = mergedTodayCompletedIds.has(quest.id) ? 1 : 0;
    return {
      ...quest,
      current,
      completed: current >= quest.target,
    };
  });
  const allCompletedToday = quests.every((quest) => quest.completed);
  const streakDays = getQuestStreakDays({
    todayAllCompleted: allCompletedToday,
    history: params.history,
    now,
  });

  return {
    quests,
    allCompletedToday,
    streakDays,
    streakSubtitle: resolveStreakSubtitle({
      streakDays,
      allCompletedToday,
    }),
  };
}

export function dayKeyToTimestamp(dayKey: string): number | null {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return null;
  return parsed.getTime();
}

export function retentionCutoffTimestamp(daysToKeep: number, now = Date.now()): number {
  const safeDays = Math.max(1, Math.floor(daysToKeep));
  return startOfLocalDayMs(now) - (safeDays - 1) * DAY_MS;
}
