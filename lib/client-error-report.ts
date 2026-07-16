export const CLIENT_ERROR_AREAS = ["route", "root"] as const;

export type ClientErrorArea = (typeof CLIENT_ERROR_AREAS)[number];

export type ClientErrorReport = {
  area: ClientErrorArea;
  digest?: string;
  errorName: string;
  path: string;
  version: 1;
};

type ErrorWithDigest = Error & { digest?: unknown };

const ERROR_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/;
const DIGEST_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/;
const MAX_PATH_LENGTH = 256;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeErrorName(value: unknown): string {
  return typeof value === "string" && ERROR_NAME_PATTERN.test(value)
    ? value
    : "UnknownError";
}

function normalizeDigest(value: unknown): string | undefined {
  return typeof value === "string" && DIGEST_PATTERN.test(value) ? value : undefined;
}

function normalizePath(value: unknown): string {
  if (typeof value !== "string") return "/";

  try {
    const parsed = new URL(value, "https://www.yourline.app");
    const pathname = parsed.pathname.slice(0, MAX_PATH_LENGTH);
    return pathname.startsWith("/") ? pathname : "/";
  } catch {
    return "/";
  }
}

export function createClientErrorReport(
  area: ClientErrorArea,
  error: unknown,
  path: string,
): ClientErrorReport {
  const errorWithDigest = error instanceof Error ? (error as ErrorWithDigest) : null;
  const digest = normalizeDigest(errorWithDigest?.digest);

  return {
    area,
    ...(digest ? { digest } : {}),
    errorName: normalizeErrorName(errorWithDigest?.name),
    path: normalizePath(path),
    version: 1,
  };
}

export function parseClientErrorReport(value: unknown): ClientErrorReport | null {
  if (!isRecord(value) || value.version !== 1) return null;
  if (!CLIENT_ERROR_AREAS.includes(value.area as ClientErrorArea)) return null;
  if (typeof value.errorName !== "string" || normalizeErrorName(value.errorName) !== value.errorName) {
    return null;
  }
  if (typeof value.path !== "string" || normalizePath(value.path) !== value.path) return null;

  const digest = normalizeDigest(value.digest);
  if (value.digest !== undefined && digest !== value.digest) return null;

  return {
    area: value.area as ClientErrorArea,
    ...(digest ? { digest } : {}),
    errorName: value.errorName,
    path: value.path,
    version: 1,
  };
}
