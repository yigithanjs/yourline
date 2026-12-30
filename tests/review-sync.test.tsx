import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { TrainingDataProvider } from "@/components/dashboard/training-data-provider";
import { StatsCoreCard } from "@/components/dashboard/stats-core-card";

const api = vi.hoisted(() => ({
  pullProgressionCloudToLocal: vi.fn(), requestProgressionCloudSync: vi.fn(),
  readBrowserSessionUser: vi.fn(), subscribeToAuthState: vi.fn(),
}));
vi.mock("@/lib/progression-cloud-sync", () => api);
vi.mock("@/lib/auth/browser-client", () => api);
vi.mock("@/components/train/club-print", () => ({ ClubPrint: () => null }));

it("recovers on retry or reconnect without showing a false empty queue or another account's response", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const owner = "yourline.progression.active-user.v1";
  localStorage.clear();
  localStorage.setItem(owner, "alice");
  api.readBrowserSessionUser.mockResolvedValue({ id: "alice" });
  api.subscribeToAuthState.mockReturnValue({ unsubscribe: vi.fn() });
  const success = { reviewsAvailable: true, appliedAnyCloudState: false };
  api.pullProgressionCloudToLocal.mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce({ ...success, reviewsAvailable: false }).mockResolvedValue(success);
  try {
    await act(async () => root.render(<TrainingDataProvider><StatsCoreCard /></TrainingDataProvider>));
    expect(host.textContent).toContain("Retry");
    expect(host.textContent).not.toContain("caught up");
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toContain("Retry");
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(host.textContent).toContain("caught up");
    let finish!: (value: typeof success) => void;
    api.pullProgressionCloudToLocal.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await act(async () => { window.dispatchEvent(new Event("online")); });
    localStorage.setItem(owner, "bob");
    api.pullProgressionCloudToLocal.mockRejectedValueOnce(Error("offline"));
    await act(async () => api.subscribeToAuthState.mock.calls[0][0]("event", { user: { id: "bob" } }));
    await act(async () => finish(success));
    expect(host.textContent).toContain("Retry");
    expect(host.textContent).not.toContain("caught up");
  } finally {
    await act(async () => root.unmount());
    localStorage.clear();
  }
});
