import { describe, expect, it } from "vitest";

import {
  parseActivationSyncRequest,
  parseMarketingConsentRequest,
} from "@/lib/server/activation/validation";
import {
  parseRatingProgressEntries,
  parseRatingProgressIncrement,
  parseRatingProgressScope,
} from "@/lib/server/rating-progress/validation";

describe("cloud data BFF validation", () => {
  it("accepts compact activation state and strips browser-only fields", () => {
    expect(
      parseActivationSyncRequest({
        marketingConsent: {
          capturedAt: 1_000,
          consented: true,
          source: "email_signup",
          version: "2026-07-16",
        },
        milestones: { signup_started: 900 },
        syncedUserId: "browser-selected-user",
      }),
    ).toEqual({
      marketingConsent: {
        capturedAt: 1_000,
        consented: true,
        source: "email_signup",
        version: "2026-07-16",
      },
      milestones: { signup_started: 900 },
    });
  });

  it("rejects invalid activation and consent payloads", () => {
    expect(parseActivationSyncRequest({ marketingConsent: null, milestones: { try_started: 0 } })).toBeNull();
    expect(parseMarketingConsentRequest({ consented: "yes", marketingConsent: null, milestones: {} })).toBeNull();
  });

  it("accepts only known rating scopes, buckets, and bounded counters", () => {
    expect(parseRatingProgressScope("crazyhouse")).toBe("crazyhouse");
    expect(parseRatingProgressScope("user-selected-table")).toBeNull();
    expect(
      parseRatingProgressEntries({
        entries: [{ attempts: 5, bucket: 1500, outplayed: 2, updatedAt: 0 }],
      }),
    ).toEqual([{ attempts: 5, bucket: 1500, outplayed: 2, updatedAt: 0 }]);
    expect(
      parseRatingProgressEntries({
        entries: [{ attempts: 1, bucket: 1500, outplayed: 2, updatedAt: 1 }],
      }),
    ).toBeNull();
    expect(parseRatingProgressIncrement({ attemptsDelta: 4, bucket: 1500, outplayedDelta: 2 })).toEqual({
      attemptsDelta: 4,
      bucket: 1500,
      outplayedDelta: 2,
    });
  });
});
