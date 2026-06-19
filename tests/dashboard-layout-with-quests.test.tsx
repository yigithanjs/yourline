import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DashboardLayoutWithQuests } from "@/components/dashboard-layout-with-quests";

vi.mock("@/components/sidebar", () => ({
  Sidebar: () => <div data-testid="sidebar">Sidebar</div>,
}));

vi.mock("@/components/daily-quests-panel", () => ({
  DailyQuestsPanel: () => <div data-testid="daily-quests-panel">Daily Quests</div>,
}));

vi.mock("@/components/dashboard/training-data-provider", () => ({
  TrainingDataProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe("dashboard layout with quests", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
  });

  it("keeps quests rail sticky on xl screens", () => {
    act(() => {
      root.render(
        <DashboardLayoutWithQuests>
          <div>Dashboard content</div>
        </DashboardLayoutWithQuests>,
      );
    });

    expect(host.querySelectorAll('[data-testid="daily-quests-panel"]').length).toBe(2);
    const stickyRail = host.querySelector<HTMLElement>("[data-dashboard-quests-sticky='true']");
    expect(stickyRail).not.toBeNull();
    expect(stickyRail?.className).toContain("xl:sticky");
    expect(stickyRail?.className).toContain("xl:top-6");

    const stickyInner = stickyRail?.querySelector<HTMLElement>("div");
    expect(stickyInner).not.toBeNull();
    expect(stickyInner?.className).toContain("xl:max-h-[calc(100vh-3rem)]");
    expect(stickyInner?.className).toContain("xl:overflow-visible");
  });
});
