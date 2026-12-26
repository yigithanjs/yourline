import { beforeEach, describe, expect, it } from "vitest";
import {
  clearWeakPositionQueue,
  collectDueByMode,
  purgeWeakPositionTombstones,
  getActiveDueWeakPositionsCount,
  getActiveWeakPositionsCount,
  getDueWeakPositions,
  getDueWeakPositionsCount,
  getFixedDueWeakPositionsCount,
  getFixedWeakPositionsCount,
  getNextActiveWeakPositions,
  getNextFixedWeakPositions,
  getNextWeakPositions,
  getQueuedWeakPositionsCount,
  markWeakPositionOutcome,
  readWeakPositionQueue,
  recordReviewOutcome,
  removeWeakPosition,
  removeWeakPositions,
  replaceWeakPositionQueue,
  upsertWeakPosition,
} from "@/lib/training-spaced-repetition";

describe("training spaced repetition", () => {
  beforeEach(() => {
    clearWeakPositionQueue();
  });

  it("queues weak positions and updates schedule on outcome", () => {
    upsertWeakPosition({ positionId: "pos-1", accuracy: 42, fingerprintSlug: "open-center" });
    let queue = readWeakPositionQueue();
    expect(queue.length).toBe(1);
    expect(queue[0]?.positionId).toBe("pos-1");

    const before = queue[0]?.nextReviewAt ?? 0;
    markWeakPositionOutcome("pos-1", "good");
    queue = readWeakPositionQueue();
    const after = queue[0]?.nextReviewAt ?? 0;
    expect(after).toBeGreaterThan(before);
  });

  it("keeps legacy selectors mapped to active queue", () => {
    upsertWeakPosition({ positionId: "pos-a", accuracy: 50 });
    upsertWeakPosition({ positionId: "pos-b", accuracy: 55 });

    const due = getDueWeakPositions(8);
    const queued = getNextWeakPositions(8);
    const dueCount = getDueWeakPositionsCount();
    const queuedCount = getQueuedWeakPositionsCount();

    expect(due.length).toBeGreaterThanOrEqual(0);
    expect(queued.length).toBeGreaterThan(0);
    expect(queuedCount).toBeGreaterThanOrEqual(queued.length);
    expect(dueCount).toBeGreaterThanOrEqual(0);
  });

  it("removes only targeted weak position ids", () => {
    upsertWeakPosition({ positionId: "pos-r1", accuracy: 45 });
    upsertWeakPosition({ positionId: "pos-r2", accuracy: 52 });
    upsertWeakPosition({ positionId: "pos-r3", accuracy: 61 });

    removeWeakPosition("pos-r2");
    const afterSingle = readWeakPositionQueue().map((item) => item.positionId);
    expect(afterSingle).toContain("pos-r1");
    expect(afterSingle).not.toContain("pos-r2");
    expect(afterSingle).toContain("pos-r3");

    const removed = removeWeakPositions(["pos-r1", "pos-r3"]);
    expect(removed).toBe(2);
    const afterBatch = readWeakPositionQueue().map((item) => item.positionId);
    expect(afterBatch).not.toContain("pos-r1");
    expect(afterBatch).not.toContain("pos-r3");
  });

  it("keeps tombstones for sync safety but excludes them from active queue counts", () => {
    upsertWeakPosition({ positionId: "pos-tomb", accuracy: 40 });
    expect(getQueuedWeakPositionsCount()).toBe(1);

    removeWeakPosition("pos-tomb");
    expect(getQueuedWeakPositionsCount()).toBe(0);

    const withDeleted = readWeakPositionQueue({ includeDeleted: true });
    expect(withDeleted.length).toBe(1);
    expect(withDeleted[0]?.positionId).toBe("pos-tomb");
    expect((withDeleted[0]?.deletedAt ?? 0) > 0).toBe(true);

    upsertWeakPosition({ positionId: "pos-tomb", accuracy: 92 });
    const revived = readWeakPositionQueue({ includeDeleted: true });
    expect(getQueuedWeakPositionsCount()).toBe(1);
    expect(revived[0]?.deletedAt ?? null).toBeNull();
  });

  it("splits active and fixed counts and due selectors", () => {
    const now = Date.now();
    replaceWeakPositionQueue([
      {
        positionId: "active-due",
        nextReviewAt: now - 1000,
        intervalDays: 1,
        easeFactor: 1.7,
        attempts: 1,
        lastAccuracy: 50,
        deletedAt: null,
        updatedAt: now,
      },
      {
        positionId: "active-upcoming",
        nextReviewAt: now + 1000,
        intervalDays: 1,
        easeFactor: 1.7,
        attempts: 1,
        lastAccuracy: 50,
        deletedAt: null,
        updatedAt: now,
      },
      {
        positionId: "fixed-due",
        nextReviewAt: now - 1000,
        intervalDays: 2,
        easeFactor: 1.8,
        attempts: 2,
        lastAccuracy: 90,
        deletedAt: now,
        updatedAt: now,
      },
    ]);

    expect(getActiveWeakPositionsCount()).toBe(2);
    expect(getFixedWeakPositionsCount()).toBe(1);
    expect(getActiveDueWeakPositionsCount()).toBe(1);
    expect(getFixedDueWeakPositionsCount()).toBe(1);
    expect(getNextActiveWeakPositions(10).length).toBe(2);
    expect(collectDueByMode("active", 10).map((row) => row.positionId)).toEqual(["active-due"]);
    expect(getNextFixedWeakPositions(10).length).toBe(1);
  });

  it("keeps active and fixed queues beyond the old 300-row total cap", () => {
    const now = Date.now();
    const activeItems = Array.from({ length: 350 }, (_, index) => ({
      positionId: `active-${index}`,
      nextReviewAt: now + index,
      intervalDays: 1,
      easeFactor: 1.7,
      attempts: 1,
      lastAccuracy: 50,
      deletedAt: null,
      updatedAt: now + index,
    }));
    const fixedItems = Array.from({ length: 50 }, (_, index) => ({
      positionId: `fixed-${index}`,
      nextReviewAt: now + index,
      intervalDays: 2,
      easeFactor: 1.8,
      attempts: 2,
      lastAccuracy: 90,
      deletedAt: now + index,
      updatedAt: now + index,
    }));

    replaceWeakPositionQueue([...activeItems, ...fixedItems]);

    expect(getActiveWeakPositionsCount()).toBe(350);
    expect(getFixedWeakPositionsCount()).toBe(50);
    expect(readWeakPositionQueue({ includeDeleted: true })).toHaveLength(400);
  });

  it("transitions active queue items to fixed on high accuracy", () => {
    upsertWeakPosition({ positionId: "pos-active-high", accuracy: 55 });
    recordReviewOutcome({
      positionId: "pos-active-high",
      queueMode: "active",
      accuracy: 88,
    });

    expect(getActiveWeakPositionsCount()).toBe(0);
    expect(getFixedWeakPositionsCount()).toBe(1);
  });

  it("keeps active queue items active on low accuracy", () => {
    upsertWeakPosition({ positionId: "pos-active-low", accuracy: 55 });
    recordReviewOutcome({
      positionId: "pos-active-low",
      queueMode: "active",
      accuracy: 70,
    });

    expect(getActiveWeakPositionsCount()).toBe(1);
    expect(getFixedWeakPositionsCount()).toBe(0);
  });

  it("keeps fixed queue items fixed on high retention", () => {
    upsertWeakPosition({ positionId: "pos-fixed-high", accuracy: 55 });
    recordReviewOutcome({ positionId: "pos-fixed-high", queueMode: "active", accuracy: 90 });
    expect(getFixedWeakPositionsCount()).toBe(1);

    recordReviewOutcome({
      positionId: "pos-fixed-high",
      queueMode: "fixed",
      accuracy: 90,
    });

    expect(getFixedWeakPositionsCount()).toBe(1);
    expect(getActiveWeakPositionsCount()).toBe(0);
  });

  it("reopens fixed queue items as active on low retention", () => {
    upsertWeakPosition({ positionId: "pos-fixed-low", accuracy: 55 });
    recordReviewOutcome({ positionId: "pos-fixed-low", queueMode: "active", accuracy: 90 });
    expect(getFixedWeakPositionsCount()).toBe(1);

    recordReviewOutcome({
      positionId: "pos-fixed-low",
      queueMode: "fixed",
      accuracy: 60,
    });

    expect(getFixedWeakPositionsCount()).toBe(0);
    expect(getActiveWeakPositionsCount()).toBe(1);
  });
  it("brings a missed long-interval review back promptly", () => {
    replaceWeakPositionQueue([{ positionId: "late", nextReviewAt: Date.now(), intervalDays: 45,
      attempts: 5, lastAccuracy: 96, easeFactor: 2.8, updatedAt: Date.now() }]);
    recordReviewOutcome({ positionId: "late", queueMode: "active", accuracy: 40 });
    expect(readWeakPositionQueue()[0].intervalDays).toBe(0.25);
  });

  it("does not treat removal as successful retention or purge retained items", () => {
    for (const positionId of ["removed", "retained"]) {
      upsertWeakPosition({ positionId, accuracy: 91 });
    }
    removeWeakPosition("removed");
    expect(getFixedWeakPositionsCount()).toBe(0);
    recordReviewOutcome({ positionId: "retained", queueMode: "active", accuracy: 90 });
    expect(getFixedWeakPositionsCount()).toBe(1);
    expect(purgeWeakPositionTombstones(-1)).toBe(1);
    expect(getFixedWeakPositionsCount()).toBe(1);
    expect(removeWeakPositions(["retained"])).toBe(1);
    expect(getFixedWeakPositionsCount()).toBe(0);
  });
});
