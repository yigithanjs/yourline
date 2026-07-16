import "server-only";

import type { ClientErrorReport } from "@/lib/client-error-report";

type LogMetadata = Record<string, boolean | number | string | null | undefined>;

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
      metadata,
      timestamp: new Date().toISOString(),
    }),
  );
}

export function logClientError(report: ClientErrorReport): void {
  console.error(
    JSON.stringify({
      area: "client.error",
      error: {
        message: "Client error boundary captured.",
        name: report.errorName,
      },
      level: "error",
      metadata: {
        boundary: report.area,
        digest: report.digest ?? null,
        path: report.path,
      },
      timestamp: new Date().toISOString(),
    }),
  );
}
