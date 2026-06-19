import { describe, expect, it, beforeEach } from "vitest";
import { enqueueStockfishTask } from "@/lib/stockfish-queue";
import {
  __resetGlobalStockfishQueueForTests,
  enqueueGlobalStockfishTask,
} from "@/lib/stockfish-singleton";

function createDeferred<T>() {
  let resolve: (value: T | PromiseLike<T>) => void = () => undefined;
  let reject: (reason?: unknown) => void = () => undefined;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe("enqueueStockfishTask", () => {
  it("recovers queue after a rejected task", async () => {
    const queueRef: { current: Promise<unknown> } = { current: Promise.resolve() };
    const order: string[] = [];

    await expect(
      enqueueStockfishTask(queueRef, async () => {
        order.push("first");
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");

    const second = await enqueueStockfishTask(queueRef, async () => {
      order.push("second");
      return "ok";
    });

    expect(second).toBe("ok");
    expect(order).toEqual(["first", "second"]);
  });
});

describe("global stockfish priority queue", () => {
  beforeEach(() => {
    __resetGlobalStockfishQueueForTests();
  });

  it("prioritizes high-priority tasks over normal tasks", async () => {
    const gate = createDeferred<void>();
    const order: string[] = [];

    const highRunning = enqueueGlobalStockfishTask(async () => {
      order.push("high-1");
      await gate.promise;
      return "high-1";
    }, {
      channel: "quick_play",
      priority: "high",
    });

    const normal = enqueueGlobalStockfishTask(async () => {
      order.push("normal");
      return "normal";
    }, {
      channel: "analysis",
      priority: "normal",
    });

    const highQueued = enqueueGlobalStockfishTask(async () => {
      order.push("high-2");
      return "high-2";
    }, {
      channel: "training",
      priority: "high",
    });

    gate.resolve();
    await Promise.all([highRunning, normal, highQueued]);
    expect(order).toEqual(["high-1", "high-2", "normal"]);
  });

  it("prevents starvation by serving a normal task after a high-priority burst", async () => {
    const gate = createDeferred<void>();
    const order: string[] = [];

    const high1 = enqueueGlobalStockfishTask(async () => {
      order.push("high-1");
      await gate.promise;
      return "high-1";
    }, {
      channel: "quick_play",
      priority: "high",
    });

    const high2 = enqueueGlobalStockfishTask(async () => {
      order.push("high-2");
      return "high-2";
    }, {
      channel: "quick_play",
      priority: "high",
    });

    const high3 = enqueueGlobalStockfishTask(async () => {
      order.push("high-3");
      return "high-3";
    }, {
      channel: "training",
      priority: "high",
    });

    const normal = enqueueGlobalStockfishTask(async () => {
      order.push("normal");
      return "normal";
    }, {
      channel: "analysis",
      priority: "normal",
    });

    const high4 = enqueueGlobalStockfishTask(async () => {
      order.push("high-4");
      return "high-4";
    }, {
      channel: "quick_play",
      priority: "high",
    });

    gate.resolve();
    await Promise.all([high1, high2, high3, normal, high4]);
    expect(order).toEqual(["high-1", "high-2", "high-3", "normal", "high-4"]);
  });
});
