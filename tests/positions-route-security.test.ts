import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchByIds, fetchByFilters } = vi.hoisted(() => ({
  fetchByFilters: vi.fn(),
  fetchByIds: vi.fn(),
}));

vi.mock("@/lib/server/position-access", () => ({
  fetchServerPositionsByFilters: fetchByFilters,
  fetchServerPositionsByOrderedIds: fetchByIds,
}));

import { POST as byIds } from "@/app/api/positions/by-ids/route";
import { POST as search } from "@/app/api/positions/search/route";
import { __testing__ } from "@/lib/server/request-security";

describe("position POST route provenance", () => {
  beforeEach(() => {
    const store = __testing__.getRateLimitStore();
    store.buckets.clear();
    store.lastCleanupAt = 0;
    fetchByFilters.mockReset();
    fetchByIds.mockReset();
  });

  it("rejects requests without browser same-origin evidence", async () => {
    const response = await byIds(
      new Request("https://www.yourline.app/api/positions/by-ids", {
        body: JSON.stringify({ ids: [] }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(403);
    expect(fetchByIds).not.toHaveBeenCalled();
  });

  it("accepts same-origin JSON position requests", async () => {
    fetchByFilters.mockResolvedValue([]);
    const response = await search(
      new Request("https://www.yourline.app/api/positions/search", {
        body: JSON.stringify({ filters: {}, seed: 1, targetCount: 5 }),
        headers: {
          "Content-Type": "application/json",
          Origin: "https://www.yourline.app",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchByFilters).toHaveBeenCalledWith({ filters: {}, seed: 1, targetCount: 5 });
  });
});
