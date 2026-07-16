import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/errors/client/route";
import { __testing__ } from "@/lib/server/request-security";

describe("client error API", () => {
  beforeEach(() => {
    const store = __testing__.getRateLimitStore();
    store.buckets.clear();
    store.lastCleanupAt = 0;
    vi.restoreAllMocks();
  });

  it("accepts and logs only a sanitized same-origin report", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = await POST(
      new Request("https://www.yourline.app/api/errors/client", {
        body: JSON.stringify({
          area: "route",
          digest: "next-123",
          errorName: "TypeError",
          message: "this field must not be logged",
          path: "/train/your-games",
          version: 1,
        }),
        headers: {
          "Content-Type": "application/json",
          Origin: "https://www.yourline.app",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(202);
    expect(consoleError).toHaveBeenCalledTimes(1);
    const logged = String(consoleError.mock.calls[0]?.[0]);
    expect(logged).toContain('"area":"client.error"');
    expect(logged).toContain('"path":"/train/your-games"');
    expect(logged).not.toContain("this field must not be logged");
  });

  it("rejects cross-origin reports", async () => {
    const response = await POST(
      new Request("https://www.yourline.app/api/errors/client", {
        body: JSON.stringify({
          area: "root",
          errorName: "Error",
          path: "/dashboard",
          version: 1,
        }),
        headers: {
          "Content-Type": "application/json",
          Origin: "https://attacker.example",
        },
        method: "POST",
      }),
    );

    expect(response.status).toBe(403);
  });
});
