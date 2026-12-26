import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEmptyRatingSparringProgress,
  isRatingSparringOutplayedRecord,
  mergeRatingSparringProgressEntries,
  normalizeRatingSparringBucket,
  readRatingSparringProgress,
  recordRatingSparringResult,
  resolveRatingSparringGoal,
} from "@/lib/rating-sparring-progress";

function installLocalStorageMock() {
  const localStore = new Map<string, string>();
  const localStorageMock: Storage = {
    getItem: (key) => localStore.get(key) ?? null,
    setItem: (key, value) => {
      localStore.set(key, value);
    },
    removeItem: (key) => {
      localStore.delete(key);
    },
    clear: () => {
      localStore.clear();
    },
    key: (index) => Array.from(localStore.keys())[index] ?? null,
    get length() {
      return localStore.size;
    },
  };

  Object.defineProperty(window, "localStorage", {
    value: localStorageMock,
    configurable: true,
    writable: true,
  });
}

describe("rating sparring progress", () => {
  beforeEach(() => {
    installLocalStorageMock();
    vi.spyOn(Date, "now").mockReturnValue(10_000);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes sampled ratings to 100-point bands", () => {
    expect(normalizeRatingSparringBucket(699)).toBe(700);
    expect(normalizeRatingSparringBucket(1970)).toBe(1900);
    expect(normalizeRatingSparringBucket(2501)).toBe(2500);
  });

  it("records outplayed points and attempts locally", () => {
    const result = recordRatingSparringResult({
      sampledRating: 2050,
      records: [
        { userAccuracy: 72, originalAccuracy: 70, tier: "acceptable" },
        { userAccuracy: 40, originalAccuracy: null, tier: "better_than_game" },
        { userAccuracy: 60, originalAccuracy: 59, tier: "acceptable" },
      ],
    });

    expect(result).toMatchObject({
      bucket: 2000,
      outplayed: 1,
      attempts: 3,
      outplayedDelta: 1,
      attemptsDelta: 3,
    });
    expect(readRatingSparringProgress(2000)).toMatchObject({
      outplayed: 1,
      attempts: 3,
    });
  });

  it("uses the shared sparring point predicate", () => {
    expect(
      isRatingSparringOutplayedRecord({
        userAccuracy: 72,
        originalAccuracy: 70,
        tier: "acceptable",
      }),
    ).toBe(true);
    expect(
      isRatingSparringOutplayedRecord({
        userAccuracy: 71.9,
        originalAccuracy: 70,
        tier: "acceptable",
      }),
    ).toBe(false);
    expect(
      isRatingSparringOutplayedRecord({
        userAccuracy: 40,
        originalAccuracy: 80,
        tier: "better_than_game",
      }),
    ).toBe(false);
    expect(
      isRatingSparringOutplayedRecord({
        userAccuracy: 40,
        originalAccuracy: null,
        tier: "better_than_game",
      }),
    ).toBe(false);
  });

  it("merges cloud progress monotonically into local progress", () => {
    recordRatingSparringResult({
      sampledRating: 1500,
      records: [
        { userAccuracy: 90, originalAccuracy: 80, tier: "acceptable" },
        { userAccuracy: 70, originalAccuracy: 60, tier: "acceptable" },
      ],
    });

    mergeRatingSparringProgressEntries([
      {
        bucket: 1500,
        outplayed: 1,
        attempts: 10,
        updatedAt: 12_000,
      },
    ]);

    expect(readRatingSparringProgress(1500)).toMatchObject({
      outplayed: 2,
      attempts: 10,
      updatedAt: 12_000,
    });
  });

  it("returns deterministic empty progress for first render", () => {
    expect(createEmptyRatingSparringProgress(1800)).toEqual({
      bucket: 1800,
      outplayed: 0,
      attempts: 0,
      updatedAt: 0,
    });
    expect(resolveRatingSparringGoal(10)).toBe(25);
  });
});
