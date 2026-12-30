import { loadDueReviewPack } from "@/lib/review-pack";
import type { PositionRow } from "@/lib/position-row";
import { describe, expect, it, vi } from "vitest";
import {
  parseReviewDueLimitParam,
  parseReviewDueModeParam,
  parseReviewDueRouteParams,
  resolveReviewDueSessionSource,
} from "@/lib/review-due-route";

describe("review due train client wiring", () => {
  it("parses mode query and supports 10-limit packs", () => {
    expect(parseReviewDueModeParam("fixed")).toBe("fixed");
    expect(parseReviewDueModeParam("active")).toBe("active");
    expect(parseReviewDueModeParam("other")).toBe("active");
    expect(parseReviewDueLimitParam("10")).toBe(10);
    expect(parseReviewDueLimitParam("12")).toBe(10);
    expect(parseReviewDueLimitParam("0")).toBe(1);
    expect(parseReviewDueLimitParam("4.8")).toBe(4);
    expect(parseReviewDueLimitParam("invalid")).toBe(3);
    expect(parseReviewDueLimitParam(null)).toBe(3);
  });

  it("routes active and fixed sessions to distinct set ids", () => {
    expect(resolveReviewDueSessionSource("active")).toEqual({
      mode: "focus",
      setId: "srs-review-active",
      setTitle: "Active weakness repair",
    });
    expect(resolveReviewDueSessionSource("fixed")).toEqual({
      mode: "focus",
      setId: "srs-review-fixed",
      setTitle: "Fixed retention review",
    });
  });

  it("parses the complete route contract from URLSearchParams-like readers", () => {
    const searchParams = new URLSearchParams(
      "mode=fixed&limit=8&source=review_lab",
    );

    expect(parseReviewDueRouteParams(searchParams)).toEqual({
      mode: "fixed",
      limit: 8,
      source: "review_lab",
    });
  });
});

describe("due review pack recovery", () => {
  const uuid = "10000000-0000-4000-8000-000000000001";
  const pg = "pgn-training:22:local";
  const rows = async (ids: string[]) => ids.map((id) => ({ id } as PositionRow));
  const failed = async () => { throw new Error("offline"); };
  const base = { ids: [pg, uuid], limit: 2, cancelled: () => false };
  it("keeps the other source usable on either read failure", async () => {
    expect(await loadDueReviewPack({ ...base, loadLocal: failed, loadDatabase: rows })).toEqual([{ id: uuid }]);
    expect(await loadDueReviewPack({ ...base, loadLocal: rows, loadDatabase: failed })).toEqual([{ id: pg }]);
    expect(await loadDueReviewPack({ ...base, loadLocal: rows, loadDatabase: rows })).toEqual([{ id: pg }, { id: uuid }]);
  });
  it("keeps the first due occurrence and discards results after a route change", async () => {
    const loadDatabase = vi.fn(rows);
    const pack = { ...base, ids: [uuid, uuid, pg], loadLocal: rows, loadDatabase };
    expect(await loadDueReviewPack(pack)).toEqual([{ id: uuid }, { id: pg }]);
    expect(loadDatabase).toHaveBeenCalledWith([uuid]);
    let cancelled = false;
    expect(await loadDueReviewPack({
      ...pack, cancelled: () => cancelled,
      loadDatabase: async (ids) => { cancelled = true; return rows(ids); },
    })).toEqual([]);
  });
  it("looks past missing positions without rescanning local games", async () => {
    const loadLocal = vi.fn(async () => [{ id: pg } as PositionRow]);
    const ids = [...Array.from({ length: 120 }, (_, i) => "gone-" + i), pg];
    expect(await loadDueReviewPack({ ...base, ids, loadLocal, loadDatabase: rows })).toEqual([{ id: pg }]);
    expect(loadLocal).toHaveBeenCalledTimes(1);
  });
});
