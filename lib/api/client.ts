import "client-only";

import type { ApiErrorResponse } from "@/lib/api/contracts/common";

const API_PATH_PATTERN = /^\/api(?:\/|\?|$)/;

export type ApiRequestOptions = Omit<RequestInit, "body" | "credentials"> & {
  body?: BodyInit | null;
  json?: unknown;
  timeoutMs?: number;
};

export type ApiJsonResponse<T> = {
  payload: T | null;
  response: Response;
};

export class ApiClientError extends Error {
  readonly payload: unknown;
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(
    message: string,
    options: {
      cause?: unknown;
      payload?: unknown;
      retryAfterSeconds?: number | null;
      status: number;
    },
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "ApiClientError";
    this.payload = options.payload;
    this.status = options.status;
    this.retryAfterSeconds = options.retryAfterSeconds ?? null;
  }
}

function assertApiPath(path: string): void {
  if (!API_PATH_PATTERN.test(path)) {
    throw new TypeError(`API requests must use a same-origin /api path: ${path}`);
  }
}

export function readRetryAfterSeconds(response: Response): number | null {
  const header = response.headers.get("retry-after")?.trim();
  if (!header) return null;
  if (/^\d+$/.test(header)) {
    const seconds = Number(header);
    return Number.isSafeInteger(seconds) ? seconds : null;
  }
  if (!header.endsWith("GMT")) return null;
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - Date.now()) / 1000)) : null;
}

function readErrorMessage(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof (payload as ApiErrorResponse).error === "string" &&
    (payload as ApiErrorResponse).error.trim()
  ) {
    return (payload as ApiErrorResponse).error;
  }
  return fallback;
}

function createRequestSignal(
  sourceSignal: AbortSignal | null | undefined,
  timeoutMs: number | undefined,
): { cleanup: () => void; signal: AbortSignal | undefined } {
  const safeTimeout =
    timeoutMs === undefined ? null : Math.max(1, Math.trunc(timeoutMs));
  if (!sourceSignal && safeTimeout === null) {
    return { cleanup: () => undefined, signal: undefined };
  }

  const controller = new AbortController();
  const abortFromSource = () => controller.abort(sourceSignal?.reason);
  if (sourceSignal?.aborted) {
    abortFromSource();
  } else {
    sourceSignal?.addEventListener("abort", abortFromSource, { once: true });
  }

  const timeout =
    safeTimeout === null
      ? null
      : window.setTimeout(
          () => controller.abort(new DOMException("API request timed out.", "TimeoutError")),
          safeTimeout,
        );

  return {
    cleanup() {
      sourceSignal?.removeEventListener("abort", abortFromSource);
      if (timeout !== null) window.clearTimeout(timeout);
    },
    signal: controller.signal,
  };
}

async function requestWithReader<T>(
  path: string,
  options: ApiRequestOptions,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  assertApiPath(path);
  const {
    body,
    headers: inputHeaders,
    json,
    signal: sourceSignal,
    timeoutMs,
    ...requestInit
  } = options;
  if (body !== undefined && json !== undefined) {
    throw new TypeError("Use either body or json for an API request, not both.");
  }

  const headers = new Headers(inputHeaders);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (json !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const requestSignal = createRequestSignal(sourceSignal, timeoutMs);
  try {
    const response = await fetch(path, {
      ...requestInit,
      body: json === undefined ? body : JSON.stringify(json),
      credentials: "same-origin",
      headers,
      signal: requestSignal.signal,
    });
    // A server may send headers and stall before the JSON body arrives.
    const result = await read(response);
    requestSignal.signal?.throwIfAborted();
    return result;
  } catch (error) {
    requestSignal.signal?.throwIfAborted();
    throw error;
  } finally {
    requestSignal.cleanup();
  }
}

export function apiRequest(path: string, options: ApiRequestOptions = {}): Promise<Response> {
  return requestWithReader(path, options, async response => response);
}

export async function readApiJson<T>(response: Response): Promise<T | null> {
  return (await response.json().catch(() => null)) as T | null;
}

export async function apiJsonResponse<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiJsonResponse<T>> {
  return requestWithReader(path, options, async response => ({
    payload: await readApiJson<T>(response), response,
  }));
}

export async function requireApiResponse(
  response: Response,
  fallbackMessage: string,
): Promise<Response> {
  if (response.ok) return response;
  const payload = await readApiJson<unknown>(response);
  throw new ApiClientError(readErrorMessage(payload, fallbackMessage), {
    payload,
    retryAfterSeconds: readRetryAfterSeconds(response),
    status: response.status,
  });
}

export async function apiJson<T>(
  path: string,
  options: ApiRequestOptions & { fallbackMessage: string },
): Promise<T> {
  const { fallbackMessage, ...requestOptions } = options;
  const { payload, response } = await apiJsonResponse<T>(path, requestOptions);
  if (!response.ok) {
    throw new ApiClientError(readErrorMessage(payload, fallbackMessage), {
      payload,
      retryAfterSeconds: readRetryAfterSeconds(response),
      status: response.status,
    });
  }
  if (payload === null) {
    throw new ApiClientError(fallbackMessage, {
      payload,
      status: response.status,
    });
  }
  return payload;
}
