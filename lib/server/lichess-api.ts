import "server-only";

const LICHESS_REQUEST_TIMEOUT_MS = 8_000;
const LICHESS_MINIMUM_BACKOFF_MS = 60_000;
const LICHESS_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

type LichessApiGlobal = typeof globalThis & {
  __yourlineLichessState?: {
    blockedUntil: number;
    inFlight: Map<string, Promise<string>>;
    queue: Promise<void>;
  };
};

export type FetchLichessPgnOptions = {
  cacheSeconds?: number;
  maxResponseBytes?: number;
  userAgent: string;
};

export class LichessApiError extends Error {
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(message: string, status: number, retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "LichessApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function getLichessState() {
  const globalObject = globalThis as LichessApiGlobal;
  globalObject.__yourlineLichessState ??= {
    blockedUntil: 0,
    inFlight: new Map(),
    queue: Promise.resolve(),
  };
  return globalObject.__yourlineLichessState;
}

function parseRetryAfterSeconds(value: string | null): number {
  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.max(60, Math.ceil(numeric));
  }

  if (value) {
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) {
      return Math.max(60, Math.ceil((timestamp - Date.now()) / 1_000));
    }
  }

  return 60;
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    void response.body?.cancel().catch(() => {});
    throw new LichessApiError("Lichess returned more data than expected.", 502);
  }

  if (!response.body) {
    const body = await response.text();
    if (new TextEncoder().encode(body).byteLength > maxBytes) {
      throw new LichessApiError("Lichess returned more data than expected.", 502);
    }
    return body;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let totalBytes = 0;
  let body = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      void reader.cancel().catch(() => {});
      throw new LichessApiError("Lichess returned more data than expected.", 502);
    }
    body += decoder.decode(value, { stream: true });
  }
  return body + decoder.decode();
}

function enqueueLichessRequest<T>(task: () => Promise<T>): Promise<T> {
  const state = getLichessState();
  const run = state.queue.then(task, task);
  state.queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function isRequestTimeout(error: unknown) {
  return !!error && typeof error === "object" && "name" in error &&
    (error.name === "TimeoutError" || error.name === "AbortError");
}

async function fetchLichessPgnUncached(
  url: string,
  options: FetchLichessPgnOptions,
): Promise<string> {
  const state = getLichessState();
  const now = Date.now();
  if (state.blockedUntil > now) {
    throw new LichessApiError(
      "Lichess is rate limiting requests right now. Try again shortly.",
      429,
      Math.max(1, Math.ceil((state.blockedUntil - now) / 1_000)),
    );
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/x-chess-pgn",
        "User-Agent": options.userAgent,
      },
      next: { revalidate: Math.max(0, Math.trunc(options.cacheSeconds ?? 60)) },
      signal: AbortSignal.timeout(LICHESS_REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (isRequestTimeout(error)) {
      throw new LichessApiError("Lichess took too long to respond.", 504);
    }
    throw new LichessApiError("Could not reach Lichess.", 502);
  }

  if (!response.ok) void response.body?.cancel().catch(() => {});
  if (response.status === 429) {
    const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get("retry-after"));
    state.blockedUntil = Date.now() + Math.max(
      LICHESS_MINIMUM_BACKOFF_MS,
      retryAfterSeconds * 1_000,
    );
    throw new LichessApiError(
      "Lichess is rate limiting requests right now. Try again shortly.",
      429,
      retryAfterSeconds,
    );
  }

  if (response.status === 404) {
    throw new LichessApiError("Lichess could not find that resource.", 404);
  }

  if (!response.ok) {
    throw new LichessApiError("Lichess could not complete the request.", 502);
  }

  try {
    return await readBoundedText(
      response,
      Math.max(1, Math.trunc(options.maxResponseBytes ?? LICHESS_MAX_RESPONSE_BYTES)),
    );
  } catch (error) {
    if (isLichessApiError(error)) throw error;
    if (isRequestTimeout(error))
      throw new LichessApiError("Lichess took too long to respond.", 504);
    throw new LichessApiError("Could not finish downloading the game.", 502);
  }
}

export function fetchLichessPgn(
  url: URL | string,
  options: FetchLichessPgnOptions,
): Promise<string> {
  const normalizedUrl = String(url);
  const state = getLichessState();
  const key = [
    normalizedUrl,
    options.userAgent,
    String(options.cacheSeconds ?? 60),
    String(options.maxResponseBytes ?? LICHESS_MAX_RESPONSE_BYTES),
  ].join("|");
  const existing = state.inFlight.get(key);
  if (existing) return existing;

  const task = enqueueLichessRequest(() => fetchLichessPgnUncached(normalizedUrl, options));
  state.inFlight.set(key, task);
  void task.then(
    () => {
      if (state.inFlight.get(key) === task) state.inFlight.delete(key);
    },
    () => {
      if (state.inFlight.get(key) === task) state.inFlight.delete(key);
    },
  );
  return task;
}

export function isLichessApiError(error: unknown): error is LichessApiError {
  return error instanceof LichessApiError;
}

export const __testing__ = {
  getLichessState,
  parseRetryAfterSeconds,
};
