import "server-only";

import { createHash, randomUUID } from "node:crypto";
import type { ClientErrorReport } from "@/lib/client-error-report";

type LogMetadata = Record<string, boolean | number | string | null | undefined>;

function pseudonymize(value: string): string {
  return `ref_${createHash("sha256").update(value).digest("base64url").slice(0, 16)}`;
}

function sanitizeMetadata(metadata: LogMetadata): LogMetadata {
  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => {
      if (typeof value !== "string") return [key, value];
      if (/user.?id/i.test(key)) return [key.replace(/id$/i, "Ref"), pseudonymize(value)];
      return [key, value.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 256)];
    }),
  );
}

export function getRequestLogMetadata(request: Request): LogMetadata {
  const suppliedRequestId =
    request.headers.get("x-vercel-id") ?? request.headers.get("x-request-id");
  const requestId =
    suppliedRequestId && /^[a-zA-Z0-9._:-]{1,128}$/.test(suppliedRequestId)
      ? suppliedRequestId
      : randomUUID();
  let path = "/unknown";
  try {
    path = new URL(request.url).pathname.slice(0, 256);
  } catch {
    // Request URLs are normally valid; keep a bounded fallback for tests/adapters.
  }
  return { method: request.method.slice(0, 16), path, requestId };
}

function serializeError(error: unknown): { message: string; name: string } {
  if (error instanceof Error) {
    return { message: error.message, name: error.name };
  }
  return { message: String(error), name: "UnknownError" };
}

export function logServerError(area: string, error: unknown, metadata: LogMetadata = {}): void {
  console.error(
    JSON.stringify({
      area,
      error: serializeError(error),
      level: "error",
      metadata: sanitizeMetadata(metadata),
      timestamp: new Date().toISOString(),
    }),
  );
}

export function logClientError(report: ClientErrorReport, metadata: LogMetadata = {}): void {
  console.error(
    JSON.stringify({
      area: "client.error",
      error: {
        message: "Client error boundary captured.",
        name: report.errorName,
      },
      level: "error",
      metadata: sanitizeMetadata({
        ...metadata,
        boundary: report.area,
        digest: report.digest ?? null,
        path: report.path,
      }),
      timestamp: new Date().toISOString(),
    }),
  );
}
