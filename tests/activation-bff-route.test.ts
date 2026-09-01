import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, readActivationPreference, repository, syncActivationState } = vi.hoisted(
  () => ({
    getUser: vi.fn(),
    readActivationPreference: vi.fn(),
    repository: { kind: "activation-repository" },
    syncActivationState: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({ auth: { getUser } })),
}));
vi.mock("@/lib/server/activation/repository", () => ({
  createActivationRepository: vi.fn(() => repository),
}));
vi.mock("@/lib/server/activation/service", () => ({
  readActivationPreference,
  syncActivationState,
}));

import { GET, POST, PUT } from "@/app/api/activation/route";
import { __testing__ } from "@/lib/server/request-security";

describe("activation API", () => {
  beforeEach(() => {
    const store = __testing__.getRateLimitStore();
    store.buckets.clear();
    store.lastCleanupAt = 0;
    getUser.mockReset();
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    readActivationPreference.mockReset();
    syncActivationState.mockReset();
  });

  it("requires an authenticated server session", async () => {
    const response = await GET(new Request("https://www.yourline.app/api/activation"));
    expect(response.status).toBe(401);
  });

  it("derives activation ownership from the session and strips injected identity", async () => {
    getUser.mockResolvedValue({
      data: { user: { created_at: "2026-08-30T00:00:00.000Z", id: "session-user" } },
      error: null,
    });
    syncActivationState.mockResolvedValue({ marketingEnabled: false });

    const response = await POST(
      new Request("https://www.yourline.app/api/activation", {
        body: JSON.stringify({
          marketingConsent: null,
          milestones: { signup_started: 1_000 },
          userId: "attacker-selected-user",
        }),
        headers: { "Content-Type": "application/json", Origin: "https://www.yourline.app" },
        method: "POST",
      }),
    );

    expect(response.status).toBe(200);
    expect(syncActivationState).toHaveBeenCalledWith(
      repository,
      { createdAt: "2026-08-30T00:00:00.000Z", id: "session-user" },
      { marketingConsent: null, milestones: { signup_started: 1_000 } },
      undefined,
    );
  });

  it("rejects cross-origin preference changes", async () => {
    const response = await PUT(
      new Request("https://www.yourline.app/api/activation", {
        body: "{}",
        headers: { "Content-Type": "application/json", Origin: "https://attacker.example" },
        method: "PUT",
      }),
    );
    expect(response.status).toBe(403);
    expect(getUser).not.toHaveBeenCalled();
  });
});
