import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, loadProgressionSnapshot, pushProgressionSnapshot, repository } = vi.hoisted(
  () => ({
    getUser: vi.fn(),
    loadProgressionSnapshot: vi.fn(),
    pushProgressionSnapshot: vi.fn(),
    repository: { kind: "progression-repository" },
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser } })),
}));
vi.mock("@/lib/server/progression/repository", () => ({
  createProgressionRepository: vi.fn(() => repository),
}));
vi.mock("@/lib/server/progression/service", () => ({
  loadProgressionSnapshot,
  pushProgressionSnapshot,
}));

import { GET, PUT } from "@/app/api/progression/snapshot/route";
import { __testing__ } from "@/lib/server/request-security";

describe("progression snapshot API", () => {
  beforeEach(() => {
    const store = __testing__.getRateLimitStore();
    store.buckets.clear();
    store.lastCleanupAt = 0;
    getUser.mockReset();
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    loadProgressionSnapshot.mockReset();
    pushProgressionSnapshot.mockReset();
  });

  it("requires an authenticated server session", async () => {
    const response = await GET(
      new Request("https://www.yourline.app/api/progression/snapshot"),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Sign in first." });
  });

  it("rejects cross-origin writes before reading session state", async () => {
    const response = await PUT(
      new Request("https://www.yourline.app/api/progression/snapshot", {
        body: "{}",
        headers: { "Content-Type": "application/json", Origin: "https://attacker.example" },
        method: "PUT",
      }),
    );

    expect(response.status).toBe(403);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("rejects malformed snapshots before reading session state", async () => {
    const response = await PUT(
      new Request("https://www.yourline.app/api/progression/snapshot", {
        body: "{}",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://www.yourline.app",
        },
        method: "PUT",
      }),
    );

    expect(response.status).toBe(400);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("derives write ownership from the authenticated session", async () => {
    const sessionUserId = "11111111-1111-4111-8111-111111111111";
    getUser.mockResolvedValue({ data: { user: { id: sessionUserId } }, error: null });
    pushProgressionSnapshot.mockResolvedValue({
      affectedRows: 0,
      changedDomains: [],
      successfulDomains: [],
    });
    const request =
      new Request("https://www.yourline.app/api/progression/snapshot", {
        body: JSON.stringify({
          options: {
            forceFull: true,
            sincePushAtByDomain: {
              user_daily_quest_days: null,
              user_lesson_stars: null,
              user_progress: null,
              user_weak_queue: null,
            },
          },
          snapshot: {
            dailyQuestDays: [],
            lessonStars: [],
            progress: {
              currentLessonId: null,
              currentUnitId: null,
              sessionsThisWeek: 0,
              sessionsWeekKey: "2026-08-31",
              streakAnchorDate: null,
              streakDays: 0,
              totalSessions: 0,
              updatedAt: 0,
            },
            weakQueue: [],
          },
          userId: "attacker-selected-user",
        }),
        headers: {
          "Content-Type": "application/json",
          Origin: "https://www.yourline.app",
        },
        method: "PUT",
      });

    const stale = request.clone();
    stale.headers.set("X-Progression-Owner", "previous-account");
    expect((await PUT(stale)).status).toBe(409);
    expect((await GET(new Request(request.url, { headers: stale.headers }))).status).toBe(409);
    expect(pushProgressionSnapshot).not.toHaveBeenCalled();
    expect(loadProgressionSnapshot).not.toHaveBeenCalled();
    const response = await PUT(request);
    expect(response.status).toBe(200);
    expect(pushProgressionSnapshot).toHaveBeenCalledWith(
      repository,
      sessionUserId,
      expect.not.objectContaining({ userId: expect.anything() }),
    );
  });
});
