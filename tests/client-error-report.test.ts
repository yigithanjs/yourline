import { describe, expect, it } from "vitest";

import {
  createClientErrorReport,
  parseClientErrorReport,
} from "@/lib/client-error-report";

describe("client error reports", () => {
  it("keeps messages, stacks, and query parameters out of the payload", () => {
    const error = new TypeError("private-email@example.com secret-token");
    Object.assign(error, { digest: "next-digest-123" });

    const report = createClientErrorReport(
      "route",
      error,
      "https://www.yourline.app/train/your-games?email=private-email@example.com#secret",
    );
    const serialized = JSON.stringify(report);

    expect(report).toEqual({
      area: "route",
      digest: "next-digest-123",
      errorName: "TypeError",
      path: "/train/your-games",
      version: 1,
    });
    expect(serialized).not.toContain("private-email@example.com");
    expect(serialized).not.toContain("secret-token");
    expect(serialized).not.toContain("stack");
  });

  it("rejects malformed reports instead of logging arbitrary fields", () => {
    expect(
      parseClientErrorReport({
        area: "route",
        errorName: "TypeError with injected text",
        path: "/dashboard",
        version: 1,
      }),
    ).toBeNull();
    expect(
      parseClientErrorReport({
        area: "route",
        errorName: "TypeError",
        path: "/dashboard?token=secret",
        version: 1,
      }),
    ).toBeNull();
  });
});
