// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ syncActivationState: vi.fn() }));

vi.mock("@/lib/browser-auth-session", () => ({
  readBrowserSessionUserId: vi.fn(async () => "session-user"),
}));
vi.mock("@/lib/api/activation-client", () => ({
  saveMarketingPreference: vi.fn(),
  syncActivationState: api.syncActivationState,
}));

import {
  __testing__,
  recordActivationMilestone,
  syncActivationMilestones,
} from "@/lib/activation-milestones";

describe("activation cloud coordinator", () => {
  beforeEach(() => {
    window.localStorage.clear();
    api.syncActivationState.mockReset();
    api.syncActivationState.mockResolvedValue({ marketingEnabled: false });
  });

  it("sends compact state without transporting the browser user ID", async () => {
    recordActivationMilestone("try_started", 1_000);
    await syncActivationMilestones();

    expect(api.syncActivationState).toHaveBeenCalledWith({
      marketingConsent: null,
      milestones: { try_started: 1_000 },
    });
    expect(__testing__.readLocalActivationState().syncedUserId).toBe("session-user");
  });
});
