import "server-only";

import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ActivationRow = {
  account_created_at: string;
  first_authenticated_at: string | null;
  marketing_consent_at: string | null;
  marketing_consent_source: string | null;
  marketing_consent_version: string | null;
  marketing_consent_withdrawn_at: string | null;
  position_completed_at: string | null;
  returned_day_1_at: string | null;
  signup_started_at: string | null;
  try_started_at: string | null;
  user_id: string;
};

export type ActivationRepository = {
  load(userId: string): Promise<ActivationRow | null>;
  upsert(row: ActivationRow): Promise<void>;
};

export function createActivationRepository(
  supabase: SupabaseServerClient,
): ActivationRepository {
  return {
    async load(userId) {
      const { data, error } = await supabase
        .from("user_activation")
        .select(
          "user_id, account_created_at, try_started_at, position_completed_at, signup_started_at, first_authenticated_at, returned_day_1_at, marketing_consent_at, marketing_consent_version, marketing_consent_source, marketing_consent_withdrawn_at",
        )
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return (data as ActivationRow | null) ?? null;
    },

    async upsert(row) {
      const { error } = await supabase
        .from("user_activation")
        .upsert(row, { onConflict: "user_id" });
      if (error) throw error;
    },
  };
}
