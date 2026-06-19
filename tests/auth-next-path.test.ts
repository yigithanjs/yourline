import { describe, expect, it } from "vitest";
import { sanitizeNextPath } from "@/lib/auth-next-path";

describe("sanitizeNextPath", () => {
  it("accepts relative app paths", () => {
    expect(sanitizeNextPath("/train/lesson/abc?mode=1")).toBe("/train/lesson/abc?mode=1");
  });

  it("rejects external URLs", () => {
    expect(sanitizeNextPath("https://evil.com", "/dashboard")).toBe("/dashboard");
  });

  it("rejects protocol-relative URLs", () => {
    expect(sanitizeNextPath("//evil.com/path", "/dashboard")).toBe("/dashboard");
  });

  it("falls back when empty", () => {
    expect(sanitizeNextPath("", "/dashboard")).toBe("/dashboard");
  });
});
