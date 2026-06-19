import type { TrainingSessionEntry } from "@/lib/training-session-storage";
import { getDailyQuestSummary, toLocalDayKey } from "@/lib/daily-quests";
import type { DailyQuestHistory } from "@/lib/daily-quest-history-storage";
import type { CloudProgressCounters } from "@/lib/progression-cloud-sync";

type StatsSummaryInput = {
  sessions: TrainingSessionEntry[];
  localSessionTotal: number;
  dailyQuestHistory: DailyQuestHistory;
  cloudProgressCounters: CloudProgressCounters | null;
};

export type StatsSummaryViewModel = {
  totalSessions: number;
  sessionsThisWeek: number;
  streakDays: number;
  streakSubtitle: string;
  latestSessionAt: number | null;
};

function startOfLocalWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay();
  start.setDate(start.getDate() - day);
  return start;
}

export function getSessionsThisWeekCount(
  sessions: TrainingSessionEntry[],
  now = Date.now(),
): number {
  if (!sessions.length) return 0;
  const threshold = startOfLocalWeek(new Date(now)).getTime();
  return sessions.filter((session) => session.createdAt >= threshold).length;
}

export function getLatestSessionTimestamp(
  sessions: TrainingSessionEntry[],
): number | null {
  if (!sessions.length) return null;
  return sessions.reduce(
    (latest, session) => Math.max(latest, session.createdAt),
    sessions[0]?.createdAt ?? 0,
  );
}

export function getStatsSummary(
  snapshot: StatsSummaryInput,
  now = Date.now(),
): StatsSummaryViewModel {
  const localTotalSessions = Math.max(snapshot.localSessionTotal, snapshot.sessions.length);
  const localSessionsThisWeek = getSessionsThisWeekCount(snapshot.sessions, now);
  const localWeekKey = toLocalDayKey(startOfLocalWeek(new Date(now)).getTime());
  const cloudTotalSessions = snapshot.cloudProgressCounters?.totalSessions;
  const totalSessions =
    typeof cloudTotalSessions === "number"
      ? Math.max(cloudTotalSessions, localTotalSessions)
      : localTotalSessions;
  const cloudSessionsThisWeek = snapshot.cloudProgressCounters?.sessionsThisWeek;
  const cloudSessionsWeekKey = snapshot.cloudProgressCounters?.sessionsWeekKey ?? null;
  const sessionsThisWeek =
    typeof cloudSessionsThisWeek === "number" && cloudSessionsWeekKey === localWeekKey
      ? Math.max(localSessionsThisWeek, cloudSessionsThisWeek)
      : localSessionsThisWeek;

  const dailyQuestSummary = getDailyQuestSummary({
    sessions: snapshot.sessions,
    history: snapshot.dailyQuestHistory,
    now,
  });

  return {
    totalSessions,
    sessionsThisWeek,
    streakDays: dailyQuestSummary.streakDays,
    streakSubtitle: dailyQuestSummary.streakSubtitle,
    latestSessionAt: getLatestSessionTimestamp(snapshot.sessions),
  };
}
