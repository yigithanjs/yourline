import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";

describe("security headers config", () => {
  it("defines a baseline CSP and anti-sniffing / anti-framing headers", async () => {
    expect(nextConfig.headers).toBeDefined();
    const routes = await nextConfig.headers?.();
    const globalHeaders = routes?.find((route) => route.source === "/:path*")
      ?.headers;
    expect(globalHeaders).toBeDefined();
    const headers = new Map(
      globalHeaders?.map((header) => [header.key, header.value]),
    );
    const csp = headers.get("Content-Security-Policy") ?? "";

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain(
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://va.vercel-scripts.com",
    );
    expect(csp).toContain(
      "connect-src 'self' https: wss: blob: https://va.vercel-scripts.com https://vitals.vercel-insights.com",
    );
    expect(csp).toContain("worker-src 'self' blob:");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
  });
});
