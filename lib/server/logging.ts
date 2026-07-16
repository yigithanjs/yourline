import "server-only";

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
