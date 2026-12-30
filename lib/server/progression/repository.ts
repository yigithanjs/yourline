import "server-only";

import type { DailyQuestDayEntry } from "@/lib/daily-quest-history-storage";
import type {
  CloudDailyQuestRow,
  CloudLessonStarRow,
  CloudProgressRow,
  CloudWeakQueueRow,
  LocalProgressRow,
} from "@/lib/progression-cloud-sync-types";
import { toIsoTimestamp } from "@/lib/progression-cloud-sync-utils";
import type { createClient } from "@/lib/supabase/server";
import type { TrainingPathLessonProgress } from "@/lib/training-path-progress";
import type { WeakPositionReview } from "@/lib/training-spaced-repetition";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ProgressionRepository = {
  loadDailyQuestDays(userId: string, since: string | null): Promise<CloudDailyQuestRow[]>;
  loadLessonStars(userId: string, since: string | null): Promise<CloudLessonStarRow[]>;
  loadProgress(userId: string, since: string | null): Promise<CloudProgressRow>;
  loadWeakQueue(userId: string, since: string | null): Promise<CloudWeakQueueRow[]>;
  upsertDailyQuestDays(userId: string, rows: DailyQuestDayEntry[]): Promise<number>;
  upsertLessonStars(userId: string, rows: TrainingPathLessonProgress[]): Promise<number>;
  upsertProgress(userId: string, row: LocalProgressRow): Promise<number>;
  upsertWeakQueue(userId: string, rows: WeakPositionReview[]): Promise<number>;
};

export function createProgressionRepository(
  supabase: SupabaseServerClient,
): ProgressionRepository {
  return {
    async loadProgress(userId, since) {
      const baseQuery = supabase
        .from("user_progress")
        .select(
          "current_unit_id, current_lesson_id, streak_days, streak_anchor_date, total_sessions, sessions_this_week, sessions_week_key, updated_at",
        )
        .eq("user_id", userId);
      const query = since ? baseQuery.gte("updated_at", since) : baseQuery;
      const { data, error } = await query.maybeSingle();
      if (error) throw error;
      return (data ?? null) as CloudProgressRow;
    },

    async loadLessonStars(userId, since) {
      const baseQuery = supabase
        .from("user_lesson_stars")
        .select("lesson_id, best_stars, best_accuracy, attempts, last_accuracy, updated_at")
        .eq("user_id", userId);
      const query = since ? baseQuery.gte("updated_at", since) : baseQuery;
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as CloudLessonStarRow[];
    },

    async loadWeakQueue(userId, since) {
      // A queue may exceed PostgREST's response cap. Continue by stable
      // primary key until an empty page, even if the server caps below 500.
      const rows: CloudWeakQueueRow[] = [];
      let cursor: string | undefined;
      for (;;) {
        let query = supabase.from("user_weak_queue")
          .select("position_id, next_review_at, interval_days, ease_factor, attempts, last_accuracy, fingerprint_slug, deleted_at, updated_at")
          .eq("user_id", userId);
        if (since) query = query.gte("updated_at", since);
        if (cursor) query = query.gt("position_id", cursor);
        const { data, error } = await query.order("position_id").limit(500);
        if (error) throw error;
        if (!data?.length) return rows;
        const next: string = data[data.length - 1].position_id;
        if (!next || (cursor && next <= cursor)) throw new Error("Review queue did not advance.");
        rows.push(...data);
        cursor = next;
      }
    },

    async loadDailyQuestDays(userId, since) {
      const baseQuery = supabase
        .from("user_daily_quest_days")
        .select("day_key, completed_quest_ids, all_completed, updated_at")
        .eq("user_id", userId);
      const query = since ? baseQuery.gte("updated_at", since) : baseQuery;
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as CloudDailyQuestRow[];
    },

    async upsertProgress(userId, row) {
      const { error } = await supabase.from("user_progress").upsert(
        {
          user_id: userId,
          current_unit_id: row.currentUnitId,
          current_lesson_id: row.currentLessonId,
          streak_days: row.streakDays,
          streak_anchor_date: row.streakAnchorDate,
          total_sessions: row.totalSessions,
          sessions_this_week: row.sessionsThisWeek,
          sessions_week_key: row.sessionsWeekKey,
        },
        { onConflict: "user_id" },
      );
      if (error) throw error;
      return 1;
    },

    async upsertLessonStars(userId, rows) {
      if (rows.length === 0) return 0;
      const { error } = await supabase.from("user_lesson_stars").upsert(
        rows.map((entry) => ({
          user_id: userId,
          lesson_id: entry.lessonId,
          best_stars: entry.bestStars,
          best_accuracy: entry.bestAccuracy,
          attempts: entry.attempts,
          last_accuracy: entry.lastAccuracy,
          updated_at: toIsoTimestamp(entry.updatedAt),
        })),
        { onConflict: "user_id,lesson_id" },
      );
      if (error) throw error;
      return rows.length;
    },

    async upsertWeakQueue(userId, rows) {
      if (rows.length === 0) return 0;
      const { error } = await supabase.from("user_weak_queue").upsert(
        rows.map((item) => ({
          user_id: userId,
          position_id: item.positionId,
          next_review_at: toIsoTimestamp(item.nextReviewAt),
          interval_days: item.intervalDays,
          ease_factor: item.easeFactor,
          attempts: item.attempts,
          last_accuracy: item.lastAccuracy,
          fingerprint_slug: item.fingerprintSlug ?? null,
          deleted_at: item.deletedAt ? toIsoTimestamp(item.deletedAt) : null,
          updated_at: toIsoTimestamp(item.updatedAt),
        })),
        { onConflict: "user_id,position_id" },
      );
      if (error) throw error;
      return rows.length;
    },

    async upsertDailyQuestDays(userId, rows) {
      if (rows.length === 0) return 0;
      const { error } = await supabase.from("user_daily_quest_days").upsert(
        rows.map((entry) => ({
          user_id: userId,
          day_key: entry.dayKey,
          completed_quest_ids: entry.completedQuestIds,
          all_completed: entry.allCompleted,
          updated_at: toIsoTimestamp(entry.updatedAt),
        })),
        { onConflict: "user_id,day_key" },
      );
      if (error) throw error;
      return rows.length;
    },
  };
}
