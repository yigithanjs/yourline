import { describe, expect, it, vi } from "vitest";

import {
  getRequestLogMetadata,
  logServerError,
} from "@/lib/server/logging";

describe("server logging", () => {
  it("adds bounded request correlation metadata", () => {
    expect(
      getRequestLogMetadata(
        new Request("https://www.yourline.app/api/progression/snapshot?secret=query", {
          headers: { "X-Request-ID": "request-123" },
          method: "PUT",
        }),
      ),
    ).toEqual({ method: "PUT", path: "/api/progression/snapshot", requestId: "request-123" });
  });

  it("pseudonymizes user IDs and emits one-line structured JSON", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logServerError("test.failure", new Error("failed"), {
      requestId: "request-123",
      userId: "11111111-1111-4111-8111-111111111111",
    });

    const logged = String(consoleError.mock.calls[0]?.[0]);
    const parsed = JSON.parse(logged) as { metadata: Record<string, string> };
    expect(parsed.metadata.requestId).toBe("request-123");
    expect(parsed.metadata.userRef).toMatch(/^ref_/);
    expect(logged).not.toContain("11111111-1111-4111-8111-111111111111");
  });
});
