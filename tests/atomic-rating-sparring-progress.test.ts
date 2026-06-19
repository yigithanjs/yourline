// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";

import {
  mergeAtomicRatingSparringProgressEntries,
  readAllAtomicRatingSparringProgress,
  readAtomicRatingSparringProgress,
  recordAtomicRatingSparringProgress,
} from "@/lib/variants/atomic-rating-sparring-progress";

describe("Atomic Rating Sparring progress", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("records Atomic progress separately by rating bucket", () => {
    recordAtomicRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
    });

    expect(readAtomicRatingSparringProgress(1500)).toMatchObject({
      attempts: 4,
      bucket: 1500,
      outplayed: 1,
    });
    expect(readAtomicRatingSparringProgress(1600)).toMatchObject({
      attempts: 0,
      bucket: 1600,
      outplayed: 0,
    });
  });

  it("merges cloud progress without lowering newer local totals", () => {
    recordAtomicRatingSparringProgress({
      attemptsDelta: 8,
      bucket: 1500,
      outplayedDelta: 3,
    });

    mergeAtomicRatingSparringProgressEntries([
      {
        attempts: 12,
        bucket: 1500,
        outplayed: 2,
        updatedAt: Date.now() + 1000,
      },
      {
        attempts: 5,
        bucket: 1700,
        outplayed: 1,
        updatedAt: Date.now() + 2000,
      },
    ]);

    expect(readAtomicRatingSparringProgress(1500)).toMatchObject({
      attempts: 12,
      outplayed: 3,
    });
    expect(readAllAtomicRatingSparringProgress().map((entry) => entry.bucket)).toEqual([
      1700,
      1500,
    ]);
  });
});
