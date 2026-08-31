import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function readProjectFile(filePath: string): string {
  return readFileSync(path.join(root, ...filePath.split("/")), "utf8");
}

function sourceFiles(directory: string): string[] {
  const absolute = path.join(root, directory);
  return readdirSync(absolute).flatMap((entry) => {
    const relative = `${directory}/${entry}`;
    const entryPath = path.join(root, relative);
    if (statSync(entryPath).isDirectory()) return sourceFiles(relative);
    return /\.(ts|tsx|js|mjs)$/.test(entry) ? [relative] : [];
  });
}

describe("public data and credential boundary", () => {
  it("keeps positions and private rating pools behind server-only RLS", () => {
    const lockPositions = readProjectFile(
      "supabase/migrations/20260523_lock_positions_server_side.sql",
    );
    const ratingPools = readProjectFile(
      "supabase/migrations/20260528_create_rating_sparring_pools.sql",
    );

    expect(lockPositions).toContain("alter table public.positions enable row level security");
    expect(lockPositions).toContain("drop policy if exists positions_select_all");
    expect(ratingPools).toContain(
      "alter table public.rating_sparring_pools enable row level security",
    );
    expect(ratingPools).not.toMatch(/create\s+policy/i);
  });

  it.each([
    ["user_progress", "20260221_create_user_progress_foundation.sql"],
    ["user_lesson_stars", "20260221_create_user_progress_foundation.sql"],
    ["user_weak_queue", "20260221_create_user_progress_foundation.sql"],
    ["user_daily_quest_days", "20260221_create_user_progress_foundation.sql"],
    ["analytics_events", "20260221_create_analytics_events.sql"],
    ["user_rating_sparring_progress", "20260508_create_user_rating_sparring_progress.sql"],
    ["user_atomic_rating_sparring_progress", "20260611_create_user_atomic_rating_sparring_progress.sql"],
    ["user_variant_rating_sparring_progress", "20260612_create_user_variant_rating_sparring_progress.sql"],
    ["user_lichess_accounts", "20260622_create_user_lichess_accounts.sql"],
    ["user_activation", "20260716_create_user_activation.sql"],
  ])("enforces owner-scoped RLS for %s", (table, migration) => {
    const sql = readProjectFile(`supabase/migrations/${migration}`);

    expect(sql).toContain(`alter table public.${table} enable row level security`);
    expect(sql).toContain("auth.uid() = user_id");
  });

  it("isolates the service-role key in the server-only Supabase module", () => {
    const privateDataClient = readProjectFile("lib/supabase/private-data.ts");
    expect(privateDataClient).toContain('import "server-only"');
    expect(privateDataClient).toContain("SUPABASE_SERVICE_ROLE_KEY");

    const unexpected = ["app", "components", "lib"]
      .flatMap(sourceFiles)
      .filter((filePath) => filePath !== "lib/supabase/private-data.ts")
      .filter((filePath) =>
        readProjectFile(filePath).includes("SUPABASE_SERVICE_ROLE_KEY"),
      );

    expect(unexpected).toEqual([]);
  });
});
