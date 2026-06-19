import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnitPathContainer } from "@/components/dashboard/unit-path";
import { renderWithUiLocale } from "@/tests/helpers/render-with-ui-locale";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
  usePathname: () => "/dashboard",
}));

vi.mock("@/components/dashboard/training-data-provider", () => ({
  useDashboardTrainingData: () => ({
    authResolved: true,
    isAuthenticated: true,
    sessions: [],
    dailyQuestHistory: { days: {} },
    cloudProgressCounters: null,
    focus: null,
    srsCounts: { due: 0, queued: 0 },
    refreshedAt: Date.now(),
    refresh: () => undefined,
  }),
}));

describe("unit path connector style", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    window.localStorage.removeItem("yourline.dashboard.connector-style.v1");
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    window.localStorage.removeItem("yourline.dashboard.connector-style.v1");
  });

  it("renders standard connectors by default", async () => {
    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const svg = host.querySelector<SVGElement>('svg[data-connector-style="standard"]');
    expect(svg).not.toBeNull();
    const firstPath = svg?.querySelector("path");
    expect(firstPath?.getAttribute("d")).toContain(" L ");
  });

  it("ignores stale wavy connector preferences", async () => {
    window.localStorage.setItem("yourline.dashboard.connector-style.v1", "wavy");

    await act(async () => {
      root.render(renderWithUiLocale(<UnitPathContainer />));
      await Promise.resolve();
    });

    const svg = host.querySelector<SVGElement>('svg[data-connector-style="standard"]');
    expect(svg).not.toBeNull();
    const firstPath = svg?.querySelector("path");
    expect(firstPath?.getAttribute("d")).toContain(" L ");
  });

});
