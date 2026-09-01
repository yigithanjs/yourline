import { describe, expect, it, vi } from "vitest";

import type { ActivationRepository } from "@/lib/server/activation/repository";
import {
  readActivationPreference,
  syncActivationState,
} from "@/lib/server/activation/service";
import type { RatingProgressRepository } from "@/lib/server/rating-progress/repository";
import {
  incrementRatingProgress,
  loadRatingProgress,
  saveRatingProgress,
} from "@/lib/server/rating-progress/service";

function activationRepository(): ActivationRepository {
  return { load: vi.fn().mockResolvedValue(null), upsert: vi.fn().mockResolvedValue(undefined) };
}

function ratingRepository(): RatingProgressRepository {
  return {
    increment: vi.fn().mockResolvedValue(null),
    load: vi.fn().mockResolvedValue([]),
    upsert: vi.fn().mockResolvedValue(undefined),
  };
}

describe("cloud data BFF services", () => {
  it("builds activation ownership from the authenticated user", async () => {
    const repository = activationRepository();
    const now = Date.UTC(2026, 8, 1, 10, 0, 0);

    const result = await syncActivationState(
      repository,
      { createdAt: "2026-08-30T10:00:00.000Z", id: "session-user" },
      {
        marketingConsent: null,
        milestones: { signup_started: now - 1_000 },
      },
      { consented: true, now },
    );

    expect(result).toEqual({ marketingEnabled: true });
    expect(repository.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        marketing_consent_source: "settings",
        marketing_consent_withdrawn_at: null,
        signup_started_at: new Date(now - 1_000).toISOString(),
        user_id: "session-user",
      }),
    );
  });

  it("reads withdrawn marketing consent as disabled", async () => {
    const repository = activationRepository();
    vi.mocked(repository.load).mockResolvedValue({
      account_created_at: "2026-08-01T00:00:00.000Z",
      first_authenticated_at: null,
      marketing_consent_at: "2026-08-02T00:00:00.000Z",
      marketing_consent_source: "settings",
      marketing_consent_version: "2026-07-16",
      marketing_consent_withdrawn_at: "2026-08-03T00:00:00.000Z",
      position_completed_at: null,
      returned_day_1_at: null,
      signup_started_at: null,
      try_started_at: null,
      user_id: "session-user",
    });

    await expect(readActivationPreference(repository, "session-user")).resolves.toEqual({
      marketingEnabled: false,
    });
  });

  it("normalizes, saves, and increments rating progress server-side", async () => {
    const repository = ratingRepository();
    vi.mocked(repository.load).mockResolvedValue([
      { attempts: 5, bucket: 1500, outplayed: 9, updated_at: "2026-09-01T00:00:00.000Z" },
      { attempts: 1, bucket: 9999, outplayed: 0, updated_at: "2026-09-01T00:00:00.000Z" },
    ]);
    await expect(loadRatingProgress(repository, "session-user", "standard")).resolves.toEqual([
      { attempts: 5, bucket: 1500, outplayed: 5, updatedAt: Date.parse("2026-09-01T00:00:00.000Z") },
    ]);

    vi.mocked(repository.load).mockResolvedValue([]);
    await saveRatingProgress(repository, "session-user", "atomic", [
      { attempts: 4, bucket: 1500, outplayed: 2, updatedAt: 100 },
    ]);
    expect(repository.upsert).toHaveBeenCalledWith(
      "session-user",
      "atomic",
      [{ attempts: 4, bucket: 1500, outplayed: 2 }],
    );

    vi.mocked(repository.increment).mockResolvedValue({
      attempts: 8,
      bucket: 1500,
      outplayed: 3,
      updated_at: "2026-09-01T01:00:00.000Z",
    });
    await expect(
      incrementRatingProgress(repository, "session-user", "crazyhouse", {
        attemptsDelta: 4,
        bucket: 1500,
        outplayedDelta: 2,
      }),
    ).resolves.toMatchObject({ attempts: 8, bucket: 1500, outplayed: 3 });
    expect(repository.increment).toHaveBeenCalledWith(
      "session-user",
      "crazyhouse",
      { attemptsDelta: 4, bucket: 1500, outplayedDelta: 2 },
    );
  });
});
