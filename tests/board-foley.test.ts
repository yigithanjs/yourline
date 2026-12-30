import { afterEach, expect, it, vi } from "vitest";
import { playChessMoveSound, prepareBoardSounds, standardMoveSound } from "@/lib/chess-move-sound";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("can recover a failed warmup and skips late or closed-context sounds", async () => {
  vi.useFakeTimers();
  const request = vi.fn().mockRejectedValueOnce(new Error("offline"))
    .mockImplementation(async () => new Response(new ArrayBuffer(8)));
  vi.stubGlobal("fetch", request);
  const start = vi.fn();
  const ctx = {
    state: "running",
    decodeAudioData: () => new Promise(resolve => setTimeout(() => resolve({}), 200)),
    createBufferSource: () => ({ start, playbackRate: {}, connect: vi.fn() }),
    createGain: () => ({ gain: {}, connect: vi.fn() }),
  };
  const context = ctx as unknown as AudioContext;
  prepareBoardSounds(context);
  await vi.advanceTimersByTimeAsync(1);
  playChessMoveSound(context, "move");
  await vi.advanceTimersByTimeAsync(250);
  expect(start).not.toHaveBeenCalled();
  playChessMoveSound(context, "check");
  await vi.advanceTimersByTimeAsync(1);
  expect(start).toHaveBeenCalledWith(0, 1.5, 0.25);
  ctx.state = "closed";
  playChessMoveSound(context, "explosion");
  await vi.advanceTimersByTimeAsync(1);
  expect(start).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(2);
});

it("keeps check and mate sounds consistent on capture and promotion", () => {
  expect(["O-O", "exd6", "Qxf7#", "e8=Q+"].map(standardMoveSound))
    .toEqual(["move", "capture", "check", "check"]);
});
