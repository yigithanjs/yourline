// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from "vitest";

import {
  readAllVariantRatingSparringProgress,
  readVariantRatingSparringProgress,
  recordVariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";

describe("generic variant Rating Sparring progress", () => {
  beforeEach(() => window.localStorage.clear());

  it("isolates Atomic and Crazyhouse progress by variant and bucket", () => {
    recordVariantRatingSparringProgress({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 1,
      variant: "atomic",
    });
    recordVariantRatingSparringProgress({
      attemptsDelta: 8,
      bucket: 1500,
      outplayedDelta: 3,
      variant: "crazyhouse",
    });

    expect(readVariantRatingSparringProgress("atomic", 1500).outplayed).toBe(1);
    expect(readVariantRatingSparringProgress("crazyhouse", 1500).outplayed).toBe(3);
    expect(readAllVariantRatingSparringProgress()).toHaveLength(2);
  });

  it("reads legacy Atomic progress forward without mixing it into Crazyhouse", () => {
    window.localStorage.setItem(
      "yourline.ratingSparring.atomicProgress.v1",
      JSON.stringify({
        1800: { attempts: 12, bucket: 1800, outplayed: 4, updatedAt: 100 },
      }),
    );

    expect(readVariantRatingSparringProgress("atomic", 1800)).toMatchObject({
      attempts: 12,
      outplayed: 4,
      variant: "atomic",
    });
    expect(readVariantRatingSparringProgress("crazyhouse", 1800)).toMatchObject({
      attempts: 0,
      outplayed: 0,
      variant: "crazyhouse",
    });
  });
});
