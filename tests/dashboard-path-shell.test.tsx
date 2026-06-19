import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DashboardPathShell } from "@/components/dashboard/dashboard-path-shell";

describe("dashboard path shell", () => {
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

  it("renders the path wrapper without the panel styling", async () => {
    await act(async () => {
      root.render(
        <DashboardPathShell>
          <div>Path</div>
        </DashboardPathShell>,
      );
      await Promise.resolve();
    });

    const shell = host.querySelector<HTMLElement>('[data-path-container-background-visible="false"]');
    expect(shell).not.toBeNull();
    expect(shell?.className).toContain("px-2");
    expect(shell?.className).not.toContain("rounded-[36px]");
    expect(shell?.className).not.toContain("border-white/7");
  });

  it("ignores old storage flags and still leaves the panel styling off", async () => {
    window.localStorage.setItem("yourline.dashboard.path-container-background-visible.v1", "0");
    await act(async () => {
      root.render(
        <DashboardPathShell>
          <div>Path</div>
        </DashboardPathShell>,
      );
      await Promise.resolve();
    });

    const shell = host.querySelector<HTMLElement>('[data-path-container-background-visible="false"]');
    expect(shell).not.toBeNull();
    expect(shell?.className).not.toContain("rounded-[36px]");
    expect(shell?.className).not.toContain("border-white/7");
  });
});
