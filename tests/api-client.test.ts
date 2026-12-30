import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ApiClientError,
  apiJson,
  apiJsonResponse,
  apiRequest,
  readRetryAfterSeconds,
} from "@/lib/api/client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API client transport", () => {
  it("sends JSON with same-origin credentials and caller headers", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiJson<{ ok: true }>("/api/example", {
        fallbackMessage: "Request failed.",
        headers: { "X-Request-Source": "test" },
        json: { value: 7 },
        method: "POST",
      }),
    ).resolves.toEqual({ ok: true });

    const [, request] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = new Headers(request.headers);
    expect(request.credentials).toBe("same-origin");
    expect(request.body).toBe(JSON.stringify({ value: 7 }));
    expect(headers.get("accept")).toBe("application/json");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("x-request-source")).toBe("test");
  });

  it("rejects requests outside the same-origin API namespace", async () => {
    vi.stubGlobal("fetch", vi.fn());

    await expect(
      apiRequest("https://example.com/api/private"),
    ).rejects.toThrow("same-origin /api path");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("normalizes server errors and retry metadata", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Slow down." }), {
          headers: { "Content-Type": "application/json", "Retry-After": "12" },
          status: 429,
        }),
      ),
    );

    const request = apiJson<{ error: string }>("/api/example", {
      fallbackMessage: "Request failed.",
    });
    await expect(request).rejects.toMatchObject({
      message: "Slow down.",
      name: "ApiClientError",
      retryAfterSeconds: 12,
      status: 429,
    });
    await request.catch((error: unknown) => {
      expect(error).toBeInstanceOf(ApiClientError);
    });
  });

  it("keeps raw HTTP status available for feature-specific retry behavior", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Try another candidate." }), {
          headers: { "Content-Type": "application/json" },
          status: 404,
        }),
      ),
    );

    const result = await apiJsonResponse<{ error: string }>("/api/example");
    expect(result.response.status).toBe(404);
    expect(result.payload).toEqual({ error: "Try another candidate." });
  });

  it("forwards caller cancellation to fetch", async () => {
    const controller = new AbortController();
    controller.abort(new DOMException("Cancelled.", "AbortError"));
    vi.stubGlobal(
      "fetch",
      vi.fn((_path: string, request: RequestInit) => {
        if (request.signal?.aborted) return Promise.reject(request.signal.reason);
        return Promise.resolve(new Response(null, { status: 204 }));
      }),
    );

    await expect(
      apiRequest("/api/example", { signal: controller.signal }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  it("does not accept both raw and JSON bodies", async () => {
    vi.stubGlobal("fetch", vi.fn());

    await expect(
      apiRequest("/api/example", { body: "raw", json: { value: 1 } }),
    ).rejects.toThrow("either body or json");
    expect(fetch).not.toHaveBeenCalled();
  });
});

it("keeps the timeout and cancellation active while the JSON body streams", async () => {
  for (const cancel of [false, true]) {
    const controller = new AbortController();
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options: RequestInit) => new Response(
      new ReadableStream({
        start(stream) {
          stream.enqueue(new TextEncoder().encode("{"));
          options.signal!.addEventListener("abort", () => stream.error(options.signal!.reason));
          if (cancel) setTimeout(() => controller.abort(), 1);
        },
      }),
    )));
    await expect(apiJsonResponse("/api/example", {
      signal: controller.signal, timeoutMs: cancel ? 500 : 25,
    })).rejects.toMatchObject({ name: cancel ? "AbortError" : "TimeoutError" });
  }
});

it("distinguishes a missing retry header from zero and accepts HTTP dates", () => {
  expect(readRetryAfterSeconds(new Response())).toBeNull();
  expect(readRetryAfterSeconds(new Response(null, {headers: { "Retry-After": "0" }}))).toBe(0);
  const date = new Date(Date.now() + 60000).toUTCString();
  expect(readRetryAfterSeconds(new Response(null, {headers: { "Retry-After": date }}))).toBeGreaterThanOrEqual(59);
});
