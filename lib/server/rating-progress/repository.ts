import "server-only";

import type { RatingProgressScope } from "@/lib/api/contracts/rating-progress";
import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type RatingProgressRow = {
  attempts: number;
  bucket: number;
  outplayed: number;
  updated_at: string;
};

export type RatingProgressRepository = {
  increment(
    userId: string,
    scope: RatingProgressScope,
    input: { attemptsDelta: number; bucket: number; outplayedDelta: number },
  ): Promise<RatingProgressRow | null>;
  load(userId: string, scope: RatingProgressScope): Promise<RatingProgressRow[]>;
  upsert(
    userId: string,
    scope: RatingProgressScope,
    rows: Array<{ attempts: number; bucket: number; outplayed: number }>,
  ): Promise<void>;
};

function isVariant(scope: RatingProgressScope): scope is "atomic" | "crazyhouse" {
  return scope !== "standard";
}

export function createRatingProgressRepository(
  supabase: SupabaseServerClient,
): RatingProgressRepository {
  return {
    async load(userId, scope) {
      if (isVariant(scope)) {
        const { data, error } = await supabase
          .from("user_variant_rating_sparring_progress")
          .select("bucket, outplayed, attempts, updated_at")
          .eq("user_id", userId)
          .eq("variant", scope);
        if (error) throw error;
        return (data ?? []) as RatingProgressRow[];
      }
      const { data, error } = await supabase
        .from("user_rating_sparring_progress")
        .select("bucket, outplayed, attempts, updated_at")
        .eq("user_id", userId);
      if (error) throw error;
      return (data ?? []) as RatingProgressRow[];
    },

    async upsert(userId, scope, rows) {
      if (rows.length === 0) return;
      if (isVariant(scope)) {
        const { error } = await supabase
          .from("user_variant_rating_sparring_progress")
          .upsert(
            rows.map((row) => ({ ...row, user_id: userId, variant: scope })),
            { onConflict: "user_id,variant,bucket" },
          );
        if (error) throw error;
        return;
      }
      const { error } = await supabase
        .from("user_rating_sparring_progress")
        .upsert(
          rows.map((row) => ({ ...row, user_id: userId })),
          { onConflict: "user_id,bucket" },
        );
      if (error) throw error;
    },

    async increment(userId, scope, input) {
      if (isVariant(scope)) {
        const { data, error } = await supabase.rpc(
          "increment_variant_rating_sparring_progress",
          {
            p_attempt_delta: input.attemptsDelta,
            p_bucket: input.bucket,
            p_outplayed_delta: input.outplayedDelta,
            p_variant: scope,
          },
        );
        if (error) throw error;
        return ((data ?? [])[0] as RatingProgressRow | undefined) ?? null;
      }
      const { data, error } = await supabase.rpc("increment_rating_sparring_progress", {
        p_attempt_delta: input.attemptsDelta,
        p_bucket: input.bucket,
        p_outplayed_delta: input.outplayedDelta,
      });
      if (error) throw error;
      return ((data ?? [])[0] as RatingProgressRow | undefined) ?? null;
    },
  };
}
