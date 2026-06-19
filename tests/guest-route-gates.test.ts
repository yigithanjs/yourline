import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardLayout from "@/app/(dashboard)/dashboard/layout";
import TrainLayout from "@/app/(dashboard)/train/layout";
import AnalysisLayout from "@/app/(dashboard)/analysis-board/layout";
import { config } from "@/proxy";
import { __testing__ } from "@/lib/supabase/proxy";

const authMocks = vi.hoisted(() => ({
  requireAuthenticatedUser: vi.fn(),
}));

vi.mock("@/lib/server-route-auth", () => ({
  requireAuthenticatedUser: authMocks.requireAuthenticatedUser,
}));

vi.mock("@/components/dashboard-layout-with-quests", () => ({
  DashboardLayoutWithQuests: ({ children }: { children: ReactNode }) =>
    children,
}));

vi.mock("@/components/dashboard-layout", () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => children,
}));

describe("guest route gates", () => {
  beforeEach(() => {
    authMocks.requireAuthenticatedUser.mockClear();
  });

  it("allows guests to browse dashboard, training, and analysis routes", async () => {
    authMocks.requireAuthenticatedUser.mockResolvedValue(null);

    await DashboardLayout({ children: "dashboard" });
    await TrainLayout({ children: "train" });
    await AnalysisLayout({ children: "analysis" });

    expect(authMocks.requireAuthenticatedUser).not.toHaveBeenCalled();
  });

  it("applies the anonymous route policy at the proxy layer", () => {
    expect(__testing__.resolveAnonymousRedirect("/dashboard")).toBeNull();
    expect(__testing__.resolveAnonymousRedirect("/train/quick-play")).toBeNull();
    expect(__testing__.resolveAnonymousRedirect("/train/lesson/test-lesson")).toBeNull();
    expect(__testing__.resolveAnonymousRedirect("/analysis-board")).toBeNull();
    expect(__testing__.resolveAnonymousRedirect("/review-lab")).toBe("/auth/login");
    expect(__testing__.resolveAnonymousRedirect("/settings")).toBe("/auth/login");
    expect(__testing__.resolveAnonymousRedirect("/upgrade")).toBeNull();
  });

  it("registers the anonymous guest-route prefixes in the proxy matcher", () => {
    expect(config.matcher).toEqual(
      expect.arrayContaining([
        "/",
        "/dashboard/:path*",
        "/train/:path*",
        "/analysis-board/:path*",
        "/stats/:path*",
        "/review-lab/:path*",
      ]),
    );

    expect(config.matcher).not.toContain("/upgrade/:path*");
    expect(config.matcher).not.toContain("/diagnoses/:path*");
  });
});
