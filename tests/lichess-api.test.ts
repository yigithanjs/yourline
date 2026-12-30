import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  __testing__,
  fetchLichessPgn,
  LichessApiError,
} from "@/lib/server/lichess-api";

const OPTIONS = { cacheSeconds: 60, userAgent: "yourline tests" };

describe("Lichess API coordinator", () => {
  beforeEach(() => {
    const state = __testing__.getLichessState();
    state.blockedUntil = 0;
    state.inFlight.clear();
    state.queue = Promise.resolve();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("deduplicates identical in-flight requests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("[Event \"Test\"]\n\n1. e4 *"));
    vi.stubGlobal("fetch", fetchMock);

    const first = fetchLichessPgn("https://lichess.org/api/games/user/example", OPTIONS);
    const second = fetchLichessPgn("https://lichess.org/api/games/user/example", OPTIONS);

    expect(first).toBe(second);
    await expect(first).resolves.toContain("Event");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("serializes different upstream requests", async () => {
    let releaseFirst: ((response: Response) => void) | undefined;
    const firstResponse = new Promise<Response>((resolve) => {
      releaseFirst = resolve;
    });
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => firstResponse)
      .mockResolvedValueOnce(new Response("second"));
    vi.stubGlobal("fetch", fetchMock);

    const first = fetchLichessPgn("https://lichess.org/api/game/first", OPTIONS);
    const second = fetchLichessPgn("https://lichess.org/api/game/second", OPTIONS);
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    releaseFirst?.(new Response("first"));
    await expect(first).resolves.toBe("first");
    await expect(second).resolves.toBe("second");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("backs off globally after a Lichess 429", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("slow down", { status: 429, headers: { "Retry-After": "2" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchLichessPgn("https://lichess.org/api/game/limited", OPTIONS),
    ).rejects.toMatchObject({ status: 429, retryAfterSeconds: 60 });
    await expect(
      fetchLichessPgn("https://lichess.org/api/game/another", OPTIONS),
    ).rejects.toBeInstanceOf(LichessApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops reading responses that exceed the route budget", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("123456")));

    await expect(
      fetchLichessPgn("https://lichess.org/api/game/large", {
        ...OPTIONS,
        maxResponseBytes: 5,
      }),
    ).rejects.toMatchObject({ status: 502 });
  });
  it("releases the queue on a timed-out response body and discards a partial game", async () => {
    const interrupted = new ReadableStream({
      start(stream) {
        stream.enqueue(new TextEncoder().encode("1. e4"));
        stream.error(new DOMException("Timeout", "TimeoutError"));
      },
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(interrupted))
      .mockResolvedValueOnce(new Response("1. c4 *")));
    const first = fetchLichessPgn("https://lichess.org/api/game/interrupted", OPTIONS);
    const second = fetchLichessPgn("https://lichess.org/api/game/next", OPTIONS);
    await expect(first).rejects.toMatchObject({ status: 504 });
    await expect(second).resolves.toBe("1. c4 *");
  });
});
