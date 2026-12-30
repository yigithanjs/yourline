import { beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/account/export/route";
import { __testing__ } from "@/lib/server/request-security";

const state = vi.hoisted(() => ({ eq: vi.fn(), unavailable: false }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "alice" } } }) },
  }),
}));
vi.mock("@/lib/supabase/private-data", () => ({
  createPrivateDataClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: (column: string, owner: string) => {
          state.eq(table, column, owner);
          return {
            limit: async () => {
              if (table === "course_progress" && state.unavailable) return { error: Error("unavailable") };
              return { count: table === "user_weak_queue" ? 2 : 1, data: [{ owner }] };
            },
          };
        },
      }),
    }),
  }),
}));
vi.mock("@/lib/server/logging", () => ({ logServerError: vi.fn(), getRequestLogMetadata: vi.fn() }));
const request = () => new Request("https://www.yourline.app/api/account/export?userId=bob");
beforeEach(() => {
  __testing__.getRateLimitStore().buckets.clear();
  state.eq.mockClear();
  state.unavailable = false;
});

it("keeps course progress and review exports scoped to the verified user and flags truncated results", async () => {
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const result = await response.json();
  expect(result.cloudData.course_progress.rows).toEqual([{ owner: "alice" }]);
  expect(result.cloudData.user_weak_queue.truncated).toBe(true);
  for (const table of Object.keys(result.cloudData)) {
    expect(state.eq).toHaveBeenCalledWith(table, "user_id", "alice");
  }
});

it("fails explicitly instead of returning a misleading export when a table is missing", async () => {
  state.unavailable = true;
  const response = await GET(request());
  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({ error: "Could not prepare your cloud data export." });
});
