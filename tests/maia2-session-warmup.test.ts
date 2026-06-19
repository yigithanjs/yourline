import { beforeEach, describe, expect, it, vi } from "vitest";

import { warmMaia2BrowserEngineIfInstalled } from "@/lib/maia2/maia2-browser-engine";
import { scheduleInstalledMaia2Warmup } from "@/lib/maia2/maia2-session-warmup";

vi.mock("@/lib/maia2/maia2-browser-engine", () => ({
  warmMaia2BrowserEngineIfInstalled: vi.fn().mockResolvedValue(true),
}));

const options = {
  fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  eloSelf: 1500,
  eloOppo: 1500,
};

describe("Maia-2 session warmup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    Reflect.deleteProperty(window, "requestIdleCallback");
    Reflect.deleteProperty(window, "cancelIdleCallback");
  });

  it("warms an installed model shortly after session entry", async () => {
    scheduleInstalledMaia2Warmup(options);

    await vi.advanceTimersByTimeAsync(400);

    expect(warmMaia2BrowserEngineIfInstalled).toHaveBeenCalledWith(options);
  });

  it("cancels a pending warmup when the session unmounts", async () => {
    const cancel = scheduleInstalledMaia2Warmup(options);
    cancel();

    await vi.advanceTimersByTimeAsync(400);

    expect(warmMaia2BrowserEngineIfInstalled).not.toHaveBeenCalled();
  });
});
