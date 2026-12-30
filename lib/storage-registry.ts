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

// Validate the entire file before overwriting any browser data. A normal
// startup migration can discard malformed entries, which is unsafe for restore.
export function prepareStorageImport(payload: unknown): StoredEntry[] {
  if (!isRecord(payload) || payload.version !== 1 || !Array.isArray(payload.entries)) {
    throw Error("Choose a Yourline backup file.");
  }
  const pending = new Map<string, StoredEntry>();
  for (const entry of payload.entries) {
    if (!isRecord(entry) || typeof entry.key !== "string" || !("value" in entry)) {
      throw Error("This backup contains an incomplete entry.");
    }
    const schema = [...registry.values()].find(item => item.key === entry.key);
    if (!schema || pending.has(entry.key)) throw Error("This backup contains unknown or duplicate data.");
    const envelope = isEnvelope(entry.value) ? entry.value : null;
    if (envelope && (!Number.isInteger(envelope.version) || envelope.version < 1 || envelope.version > schema.version)) {
      throw Error("This backup uses an unsupported version.");
    }
    let value = envelope ? envelope.data : entry.value;
    if (!schema.validate(value)) {
      // Only earlier settings have a compatible partial-object migration.
      if (schema.id !== "quick_play_settings" || envelope?.version === schema.version ||
          !isRecord(value) || !Object.keys(value).some(key => Object.hasOwn(schema.fallback as object, key))) {
        throw Error("This backup contains invalid training data.");
      }
      value = schema.migrate?.(value);
      if (!schema.validate(value)) throw Error("This backup contains invalid settings.");
    }
    pending.set(entry.key, { key: entry.key, value: toEnvelope(schema, value) });
  }
  if (!pending.size) throw Error("This backup is empty.");
  return [...pending.values()];
}

export function importRegisteredStorage(payload: unknown): ImportStorageResult {
  const result: ImportStorageResult = { applied: [], skipped: [], errors: [] };
  const previous = new Map<string, string | null>();
  try {
    const entries = prepareStorageImport(payload);
    for (const { key, value } of entries) {
      previous.set(key, window.localStorage.getItem(key));
      window.localStorage.setItem(key, JSON.stringify(value));
      result.applied.push(key);
    }
  } catch {
    result.errors.push("Restore failed.");
    for (const key of [...result.applied].reverse()) {
      try {
        const old = previous.get(key);
        if (old == null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, old);
        result.applied = result.applied.filter(item => item !== key);
      } catch {
        result.errors.push(key);
      }
    }
  }
  return result;
}

export function clearRegisteredStorage(): void {
  for (const schema of registry.values()) {
    removeSchema(schema);
  }
}
