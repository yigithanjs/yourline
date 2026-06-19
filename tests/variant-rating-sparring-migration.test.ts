// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("generic variant Rating Sparring migration", () => {
  it("keeps progress owner-only and carries Atomic rows forward", () => {
    const sql = readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/20260612_create_user_variant_rating_sparring_progress.sql",
      ),
      "utf8",
    );

    expect(sql).toContain("primary key (user_id, variant, bucket)");
    expect(sql).toContain("auth.uid() = user_id");
    expect(sql).toContain("from public.user_atomic_rating_sparring_progress");
    expect(sql).toContain("'atomic'");
    expect(sql).toContain("increment_variant_rating_sparring_progress");
    expect(sql).toContain("p_variant not in ('atomic', 'crazyhouse')");
  });
});
