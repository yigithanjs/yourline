import {
  STORAGE_WARNING_EVENT,
  canUseClientStorage,
  readStorageText,
  removeStorageKey,
  writeStorageText,
  type StorageWarningDetail,
} from "@/lib/client-storage";

export type StorageSchema<T> = {
  id: string;
  key: string;
  version: number;
  fallback: T;
  validate: (value: unknown) => value is T;
  migrate?: (value: unknown) => T | null;
};

type StorageEnvelope<T> = {
  version: number;
  data: T;
};

type StoredEntry = {
  key: string;
  value: unknown;
};

export type ExportedStorageSnapshot = {
  version: 1;
  exportedAt: number;
  entries: StoredEntry[];
};

export type ImportStorageResult = {
  applied: string[];
  skipped: string[];
  errors: string[];
};

const registry = new Map<string, StorageSchema<unknown>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isEnvelope(value: unknown): value is StorageEnvelope<unknown> {
  if (!isRecord(value)) return false;
  return typeof value.version === "number" && "data" in value;
}

function emitWarning(detail: StorageWarningDetail) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent<StorageWarningDetail>(STORAGE_WARNING_EVENT, { detail }));
  } catch {
    // no-op
  }
}

function parseRaw(raw: string): unknown {
  return JSON.parse(raw) as unknown;
}

function toEnvelope<T>(schema: StorageSchema<T>, value: T): StorageEnvelope<T> {
  return {
    version: schema.version,
    data: value,
  };
}

export function registerStorageSchema<T>(schema: StorageSchema<T>): void {
  registry.set(schema.id, schema as StorageSchema<unknown>);
}

export function listRegisteredStorageSchemas(): StorageSchema<unknown>[] {
  return [...registry.values()];
}

export function readSchema<T>(schema: StorageSchema<T>): T {
  if (!canUseClientStorage()) return schema.fallback;
  const raw = readStorageText(schema.key);
  if (!raw) return schema.fallback;

  try {
    const parsed = parseRaw(raw);

    if (isEnvelope(parsed) && parsed.version === schema.version && schema.validate(parsed.data)) {
      return parsed.data;
    }

    if (schema.migrate) {
      const migrated = schema.migrate(parsed);
      if (migrated !== null && schema.validate(migrated)) {
        writeSchema(schema, migrated);
        return migrated;
      }
    }

    if (schema.validate(parsed)) {
      writeSchema(schema, parsed);
      return parsed;
    }

    removeStorageKey(schema.key);
    emitWarning({ key: schema.key, reason: "invalid_shape" });
    return schema.fallback;
  } catch (error) {
    removeStorageKey(schema.key);
    emitWarning({
      key: schema.key,
      reason: "invalid_json",
      message: error instanceof Error ? error.message : String(error),
    });
    return schema.fallback;
  }
}

export function writeSchema<T>(schema: StorageSchema<T>, value: T): boolean {
  if (!canUseClientStorage()) return false;
  if (!schema.validate(value)) {
    emitWarning({ key: schema.key, reason: "invalid_shape" });
    return false;
  }
  return writeStorageText(schema.key, JSON.stringify(toEnvelope(schema, value)));
}

export function removeSchema(schema: StorageSchema<unknown>): void {
  if (!canUseClientStorage()) return;
  removeStorageKey(schema.key);
}

export function exportRegisteredStorage(): ExportedStorageSnapshot {
  const entries: StoredEntry[] = [];
  if (!canUseClientStorage()) {
    return {
      version: 1,
      exportedAt: Date.now(),
      entries,
    };
  }

  for (const schema of registry.values()) {
    const raw = readStorageText(schema.key);
    if (!raw) continue;
    try {
      entries.push({
        key: schema.key,
        value: parseRaw(raw),
      });
    } catch {
      // Ignore corrupted entries in export payload.
    }
  }

  return {
    version: 1,
    exportedAt: Date.now(),
    entries,
  };
}

export function importRegisteredStorage(payload: unknown): ImportStorageResult {
  const result: ImportStorageResult = { applied: [], skipped: [], errors: [] };
  if (!canUseClientStorage()) return result;
  if (!isRecord(payload) || payload.version !== 1 || !Array.isArray(payload.entries)) {
    result.errors.push("Invalid backup payload shape.");
    return result;
  }

  for (const entry of payload.entries) {
    if (!isRecord(entry) || typeof entry.key !== "string" || !("value" in entry)) {
      result.skipped.push("unknown-entry");
      continue;
    }
    const schema = [...registry.values()].find((item) => item.key === entry.key);
    if (!schema) {
      result.skipped.push(entry.key);
      continue;
    }
    try {
      const loaded = isEnvelope(entry.value) ? entry.value.data : entry.value;
      const normalized =
        schema.validate(loaded)
          ? loaded
          : schema.migrate?.(entry.value) ?? schema.migrate?.(loaded) ?? null;

      if (normalized === null || !schema.validate(normalized)) {
        result.errors.push(schema.key);
        continue;
      }
      if (writeSchema(schema as StorageSchema<unknown>, normalized)) {
        result.applied.push(schema.key);
      } else {
        result.errors.push(schema.key);
      }
    } catch {
      result.errors.push(schema.key);
    }
  }

  return result;
}

export function clearRegisteredStorage(): void {
  for (const schema of registry.values()) {
    removeSchema(schema);
  }
}
