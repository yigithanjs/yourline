import { afterEach, expect, it, vi } from "vitest";
import { queueRatingSync } from "@/lib/rating-progress-queue";

afterEach(() => vi.unstubAllGlobals());

it("uses separate locks by scope and never retries a write after it has started", async () => {
  const request = vi.fn((_key: string, run: () => Promise<number>) => run());
  vi.stubGlobal("navigator", { locks: { request } });
  const failed = vi.fn(async () => { throw Error("response interrupted"); });
  await expect(queueRatingSync("alice", "standard", failed)).rejects.toThrow("response interrupted");
  expect(failed).toHaveBeenCalledTimes(1);
  await expect(queueRatingSync("alice", "atomic", async () => 3)).resolves.toBe(3);
  expect(request.mock.calls[0][0]).not.toBe(request.mock.calls[1][0]);
});

it("keeps a local queue if the browser refuses locks and releases it after failure", async () => {
  vi.stubGlobal("navigator", { locks: { request: vi.fn().mockRejectedValue(Error("unavailable")) } });
  const events: number[] = [];
  const first = queueRatingSync("alice", "standard", async () => {
    events.push(1);
    await Promise.resolve();
    events.push(2);
    throw Error("offline");
  });
  const second = queueRatingSync("alice", "standard", async () => { events.push(3); });
  await expect(first).rejects.toThrow("offline");
  await second;
  expect(events).toEqual([1,2,3]);
});
