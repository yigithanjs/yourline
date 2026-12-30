import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useCourseProgress } from "@/components/course/use-course-progress";
import type { Progress } from "@/lib/course/progress";

const api = vi.hoisted(() => ({ pullProgress: vi.fn(), pushProgress: vi.fn(), subscribeToAuthState: vi.fn() }));
vi.mock("@/lib/api/course-client", () => api);
vi.mock("@/lib/auth/browser-client", () => api);
vi.mock("@/lib/utils", () => ({ hasEnvVars: true }));

it("retries after reconnect, clears on sign-out and ignores an old login's late response", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const catalog = { morphy: 42 };
  const row = { lesson: "morphy", revision: 42, total: 4, reached: 2 };
  const login = (id?: string) => api.subscribeToAuthState.mock.calls[0][0]("event", id ? { user: {id} } : null);
  const unsubscribe = vi.fn();
  api.subscribeToAuthState.mockReturnValue({ unsubscribe });
  api.pullProgress.mockRejectedValueOnce(Error("offline")).mockResolvedValue([]);
  api.pushProgress.mockRejectedValueOnce(Error("offline")).mockResolvedValue(undefined);
  localStorage.clear();
  function Harness() {
    const state = useCourseProgress(catalog);
    return <button onClick={() => state?.report(row)}>{state?.owner ?? "guest"}-{state?.rows.morphy?.reached ?? 0}</button>;
  }
  try {
    await act(async () => root.render(<Harness />));
    await act(async () => login("alice"));
    await act(async () => host.querySelector("button")!.click());
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(host.textContent).toBe("alice-2");
    expect(api.pushProgress).toHaveBeenCalledTimes(2);
    expect(api.pushProgress).toHaveBeenLastCalledWith("alice", row);
    let resolve!: (rows: Progress[]) => void;
    api.pullProgress.mockReturnValueOnce(new Promise<Progress[]>(done => {resolve = done;}));
    await act(async () => { window.dispatchEvent(new Event("focus")); });
    await act(async () => login());
    expect(host.textContent).toBe("guest-0");
    await act(async () => login("bob"));
    await act(async () => resolve([{...row, reached:4}]));
    expect(host.textContent).toBe("bob-0");
    expect(api.pushProgress).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
  }
  expect(unsubscribe).toHaveBeenCalled();
});
