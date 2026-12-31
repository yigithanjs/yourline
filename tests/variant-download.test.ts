import { afterEach, expect, it, vi } from "vitest";
import { createFairyStockfishAnalysisEngine } from "@/lib/variants/fairy-stockfish-runtime";

class TestWorker extends EventTarget {
  static active: TestWorker;
  constructor() {
    super();
    TestWorker.active = this;
  }
  postMessage() {}
  terminate = vi.fn();
  send(type: string) {
    this.dispatchEvent(new MessageEvent("message", { data: { type } }));
  }
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("allows a slow active download, stops a stalled download and supports retry", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("crossOriginIsolated", true);
  vi.stubGlobal("Worker", TestWorker);
  const starting = createFairyStockfishAnalysisEngine("atomic");
  const worker = TestWorker.active;
  vi.advanceTimersByTime(45000);
  worker.send("downloading");
  vi.advanceTimersByTime(45000);
  expect(worker.terminate).not.toHaveBeenCalled();
  worker.send("ready");
  const engine = await starting;
  engine.dispose();
  vi.advanceTimersByTime(31000);
  const stuck = createFairyStockfishAnalysisEngine("atomic");
  const stale = TestWorker.active;
  vi.advanceTimersByTime(60001);
  await expect(stuck).rejects.toThrow("did not become ready");
  expect(stale.terminate).toHaveBeenCalled();
  const retry = createFairyStockfishAnalysisEngine("atomic");
  expect(TestWorker.active).not.toBe(stale);
  TestWorker.active.send("ready");
  (await retry).dispose();
  vi.advanceTimersByTime(31000);
});
