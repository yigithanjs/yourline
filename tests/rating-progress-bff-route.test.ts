import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, repository, saveRatingProgress } = vi.hoisted(() => ({
  getUser: vi.fn(),
  repository: { kind: "rating-progress-repository" },
  saveRatingProgress: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser } })),
}));
vi.mock("@/lib/server/rating-progress/repository", () => ({
  createRatingProgressRepository: vi.fn(() => repository),
}));
vi.mock("@/lib/server/rating-progress/service", () => ({
  incrementRatingProgress: vi.fn(),
  loadRatingProgress: vi.fn(),
  saveRatingProgress,
}));

import { PUT } from "@/app/api/rating-progress/[scope]/route";
import { __testing__ } from "@/lib/server/request-security";

describe("rating progress API", () => {
  beforeEach(() => {
    const store = __testing__.getRateLimitStore();
    store.buckets.clear();
    store.lastCleanupAt = 0;
    getUser.mockReset();
    getUser.mockResolvedValue({ data: { user: { id: "session-user" } }, error: null });
    saveRatingProgress.mockReset();
    saveRatingProgress.mockResolvedValue([]);
  });

  it("uses the authenticated identity for snapshot writes", async () => {
    const response = await PUT(
      new Request("https://www.yourline.app/api/rating-progress/atomic", {
        body: JSON.stringify({
          entries: [{ attempts: 4, bucket: 1500, outplayed: 1, updatedAt: 1_000 }],
          userId: "attacker-selected-user",
        }),
        headers: { "Content-Type": "application/json", Origin: "https://www.yourline.app" },
        method: "PUT",
      }),
      { params: Promise.resolve({ scope: "atomic" }) },
    );

    expect(response.status).toBe(200);
    expect(saveRatingProgress).toHaveBeenCalledWith(
      repository,
      "session-user",
      "atomic",
      [{ attempts: 4, bucket: 1500, outplayed: 1, updatedAt: 1_000 }],
    );
  });

  it("rejects requests started under a previous login", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "new-user" } }, error: null });
    const response = await PUT(
      new Request("https://www.yourline.app/api/rating-progress/standard", {
        method:"PUT", body: JSON.stringify({entries: []}),
        headers: {"Content-Type":"application/json", Origin:"https://www.yourline.app","X-Rating-Owner":"old-user"},
      }),
      {params:Promise.resolve({scope:"standard"})},
    );
    expect(response.status).toBe(401);
    expect(saveRatingProgress).not.toHaveBeenCalled();
  });

  it("rejects unknown scopes before session access", async () => {
    const response = await PUT(
      new Request("https://www.yourline.app/api/rating-progress/private-table", {
        body: JSON.stringify({ entries: [] }),
        headers: { "Content-Type": "application/json", Origin: "https://www.yourline.app" },
        method: "PUT",
      }),
      { params: Promise.resolve({ scope: "private-table" }) },
    );

    expect(response.status).toBe(404);
    expect(getUser).not.toHaveBeenCalled();
  });
});
