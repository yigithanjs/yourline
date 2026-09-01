import { beforeEach, describe, expect, it } from "vitest";

import {
  __testing__,
  checkRequestRateLimit,
  isSameOriginMutation,
  readJsonBody,
  resolveRequestClientAddress,
} from "@/lib/server/request-security";

describe("request security", () => {
  beforeEach(() => {
    const store = __testing__.getRateLimitStore();
    store.buckets.clear();
    store.lastCleanupAt = 0;
  });

  it("uses platform client headers and enforces a fixed request window", () => {
    const request = new Request("https://www.yourline.app/api/test", {
      headers: { "x-vercel-forwarded-for": "203.0.113.7, 10.0.0.1" },
    });

    expect(resolveRequestClientAddress(request)).toBe("203.0.113.7");
    expect(
      checkRequestRateLimit(request, { limit: 2, scope: "test", windowMs: 60_000 }, 1_000),
    ).toMatchObject({ allowed: true, remaining: 1 });
    expect(
      checkRequestRateLimit(request, { limit: 2, scope: "test", windowMs: 60_000 }, 2_000),
    ).toMatchObject({ allowed: true, remaining: 0 });
    expect(
      checkRequestRateLimit(request, { limit: 2, scope: "test", windowMs: 60_000 }, 3_000),
    ).toMatchObject({ allowed: false, remaining: 0 });
    expect(
      checkRequestRateLimit(request, { limit: 2, scope: "test", windowMs: 60_000 }, 61_001),
    ).toMatchObject({ allowed: true, remaining: 1 });
  });

  it("can isolate authenticated account limits behind the same IP", () => {
    const request = new Request("https://www.yourline.app/api/account/export");
    const policy = { identifier: "user-a", limit: 1, scope: "export", windowMs: 60_000 };

    expect(checkRequestRateLimit(request, policy, 1_000).allowed).toBe(true);
    expect(checkRequestRateLimit(request, policy, 2_000).allowed).toBe(false);
    expect(
      checkRequestRateLimit(request, { ...policy, identifier: "user-b" }, 2_000).allowed,
    ).toBe(true);
  });

  it("resets a bucket when a reused scope changes policy", () => {
    const request = new Request("https://www.yourline.app/api/test");
    expect(
      checkRequestRateLimit(request, { limit: 1, scope: "reconfigured", windowMs: 60_000 }, 1_000).allowed,
    ).toBe(true);
    expect(
      checkRequestRateLimit(request, { limit: 5, scope: "reconfigured", windowMs: 60_000 }, 2_000),
    ).toMatchObject({ allowed: true, remaining: 4 });
  });

  it("parses bounded JSON and rejects unsupported or oversized bodies", async () => {
    const valid = await readJsonBody<{ value: number }>(
      new Request("https://www.yourline.app/api/test", {
        body: JSON.stringify({ value: 4 }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      }),
      128,
    );
    expect(valid).toEqual({ ok: true, value: { value: 4 } });

    const unsupported = await readJsonBody(
      new Request("https://www.yourline.app/api/test", {
        body: "value=4",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        method: "POST",
      }),
    );
    expect(unsupported).toMatchObject({ ok: false, status: 415 });

    const missingMediaType = await readJsonBody(
      new Request("https://www.yourline.app/api/test", {
        body: JSON.stringify({ value: 4 }),
        method: "POST",
      }),
    );
    expect(missingMediaType).toMatchObject({ ok: false, status: 415 });

    const oversized = await readJsonBody(
      new Request("https://www.yourline.app/api/test", {
        body: JSON.stringify({ value: "too large" }),
        headers: { "Content-Length": "1000", "Content-Type": "application/json" },
        method: "POST",
      }),
      20,
    );
    expect(oversized).toMatchObject({ ok: false, status: 413 });
  });

  it("rejects cross-origin browser mutations", () => {
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete", {
          headers: { Origin: "https://attacker.example" },
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete", {
          headers: { Origin: "https://www.yourline.app" },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete"),
      ),
    ).toBe(false);
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete", {
          headers: { "Sec-Fetch-Site": "same-origin" },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete", {
          headers: { Referer: "https://www.yourline.app/settings" },
        }),
      ),
    ).toBe(true);
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete", {
          headers: { Referer: "https://attacker.example/form" },
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginMutation(
        new Request("https://www.yourline.app/api/account/delete", {
          headers: {
            Origin: "https://www.yourline.app",
            "Sec-Fetch-Site": "cross-site",
          },
        }),
      ),
    ).toBe(false);
    expect(
      isSameOriginMutation(
        new Request("http://localhost:3000/api/account/delete", {
          headers: {
            Host: "127.0.0.1:3000",
            Origin: "http://127.0.0.1:3000",
            "Sec-Fetch-Site": "same-origin",
          },
        }),
      ),
    ).toBe(true);
  });
});
