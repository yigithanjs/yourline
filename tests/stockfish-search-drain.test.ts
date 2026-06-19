import { afterEach, describe, expect, it, vi } from "vitest";
import { stopAndDrainStockfishSearch } from "@/lib/stockfish-search-drain";
import { createStockfishReliabilityDiagnostics } from "@/lib/stockfish-reliability";

class FakeWorker {
  public messages: string[] = [];

  private listeners = new Set<(event: MessageEvent) => void>();

  postMessage(message: string) {
    this.messages.push(message);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (type !== "message") return;
    if (typeof listener === "function") {
      this.listeners.add(listener as (event: MessageEvent) => void);
    }
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    if (type !== "message") return;
    if (typeof listener === "function") {
      this.listeners.delete(listener as (event: MessageEvent) => void);
    }
  }

  emitMessage(data: string) {
    const event = { data } as MessageEvent;
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}

describe("stopAndDrainStockfishSearch", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends stop/isready and resolves on readyok", async () => {
    const worker = new FakeWorker();
    const draining = stopAndDrainStockfishSearch(worker as unknown as Worker, {
      timeoutMs: 500,
    });

    expect(worker.messages).toEqual(["stop", "isready"]);

    let resolved = false;
    draining.then(() => {
      resolved = true;
    });
    await Promise.resolve();
    expect(resolved).toBe(false);

    worker.emitMessage("readyok");
    await draining;
    expect(resolved).toBe(true);
  });

  it("resolves on timeout when readyok is never emitted", async () => {
    vi.useFakeTimers();
    const worker = new FakeWorker();
    const draining = stopAndDrainStockfishSearch(worker as unknown as Worker, {
      timeoutMs: 250,
      mode: "interactive",
    });

    expect(worker.messages).toEqual(["stop", "isready"]);

    let resolved = false;
    draining.then(() => {
      resolved = true;
    });

    await vi.advanceTimersByTimeAsync(249);
    expect(resolved).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await draining;
    expect(resolved).toBe(true);
  });

  it("retries strict summary drain once and reports timeout diagnostics", async () => {
    vi.useFakeTimers();
    const worker = new FakeWorker();
    const diagnostics = createStockfishReliabilityDiagnostics();
    const draining = stopAndDrainStockfishSearch(worker as unknown as Worker, {
      mode: "summary",
      strictReady: true,
      timeoutMs: 200,
      diagnostics,
    });

    expect(worker.messages).toEqual(["stop", "isready"]);

    await vi.advanceTimersByTimeAsync(200);
    expect(worker.messages).toEqual(["stop", "isready", "isready"]);

    await vi.advanceTimersByTimeAsync(120);
    await draining;
    expect(diagnostics.drainTimeoutCount).toBe(1);
  });
});
