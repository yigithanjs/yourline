import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import ReviewLabPage from "@/app/(dashboard)/review-lab/page";

vi.mock("@/components/dashboard/stats-core-card", () => ({
  StatsCoreCard: () =>
    createElement("article", { "data-testid": "stats-core-card" }),
}));

vi.mock("@/components/dashboard/training-data-provider", () => ({
  TrainingDataProvider: ({ children }: { children: ReactNode }) =>
    createElement("div", { "data-testid": "training-data-provider" }, children),
}));

vi.mock("@/components/dashboard/stats-page-header", () => ({
  StatsPageHeader: () =>
    createElement("header", { "data-testid": "stats-page-header" }),
}));

describe("review lab page composition", () => {
  it("uses core stats card and removes deep analytics modules", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);

    await act(async () => {
      root.render(createElement(ReviewLabPage));
    });

    expect(host.querySelector("[data-testid='stats-page-header']")).not.toBeNull();
    expect(host.querySelector("[data-testid='training-data-provider']")).not.toBeNull();
    expect(host.querySelector("[data-testid='stats-core-card']")).not.toBeNull();
    expect(host.textContent).not.toContain("Deep Insights");
    expect(host.textContent).not.toContain("Session Overview");

    await act(async () => {
      root.unmount();
    });
  });
});
