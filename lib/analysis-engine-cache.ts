import { readStorageJson, writeStorageJson } from "@/lib/client-storage";
import type { StockfishMultiPvLine } from "@/lib/stockfish-insight";
import { stableHash } from "@/lib/variation-id";

const ANALYSIS_CACHE_KEY = "yourline.analysisBoard.engineCache.v4";
const MAX_ENTRIES = 400;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type PersistedAnalysisEntry = {
  key: string;
  fen: string;
  movetimeMs: number;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string | null;
  depthReached: number;
  targetDepth: number;
  multiPv: StockfishMultiPvLine[];
  updatedAt: number;
};

type PersistedPayload = {
  version: 4;
  entries: PersistedAnalysisEntry[];
};

let hydrated = false;
let memory = new Map<string, PersistedAnalysisEntry>();

function nowMs(): number {
  return Date.now();
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isEntry(value: unknown): value is PersistedAnalysisEntry {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.key === "string" &&
    typeof record.fen === "string" &&
    isFiniteNumber(record.movetimeMs) &&
    (record.scoreCp === null || isFiniteNumber(record.scoreCp)) &&
    (record.mateIn === null || isFiniteNumber(record.mateIn)) &&
    (record.bestMoveUci === null || typeof record.bestMoveUci === "string") &&
    isFiniteNumber(record.depthReached) &&
    isFiniteNumber(record.targetDepth) &&
    Array.isArray(record.multiPv) &&
    isFiniteNumber(record.updatedAt)
  );
}

function isPayload(value: unknown): value is PersistedPayload {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.version !== 4) return false;
  if (!Array.isArray(record.entries)) return false;
  return record.entries.every(isEntry);
}

function toStorageKey(fen: string, movetimeMs: number): string {
  return stableHash(`${fen}|t${movetimeMs}`);
}

function pruneEntries(entries: PersistedAnalysisEntry[]): PersistedAnalysisEntry[] {
  const cutoff = nowMs() - MAX_AGE_MS;
  return [...entries]
    .filter((entry) => entry.updatedAt >= cutoff)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ENTRIES);
}

function ensureHydrated() {
  if (hydrated) return;
  hydrated = true;
  const payload = readStorageJson<PersistedPayload>(ANALYSIS_CACHE_KEY, {
    fallback: { version: 4, entries: [] },
    validate: isPayload,
    clearOnCorrupt: true,
  });
  const normalized = pruneEntries(payload.entries);
  memory = new Map(normalized.map((entry) => [entry.key, entry]));
}

function flush() {
  const entries = pruneEntries([...memory.values()]);
  memory = new Map(entries.map((entry) => [entry.key, entry]));
  writeStorageJson<PersistedPayload>(ANALYSIS_CACHE_KEY, {
    version: 4,
    entries,
  });
}

export function readPersistedAnalysis(
  fen: string,
  movetimeMs: number,
): PersistedAnalysisEntry | null {
  ensureHydrated();
  const key = toStorageKey(fen, movetimeMs);
  const hit = memory.get(key);
  if (!hit) return null;
  if (hit.fen !== fen || hit.movetimeMs !== movetimeMs) return null;
  if (hit.updatedAt < nowMs() - MAX_AGE_MS) {
    memory.delete(key);
    flush();
    return null;
  }
  return hit;
}

export function writePersistedAnalysis(
  entry: Omit<PersistedAnalysisEntry, "key" | "updatedAt">,
): void {
  ensureHydrated();
  const key = toStorageKey(entry.fen, entry.movetimeMs);
  memory.set(key, {
    ...entry,
    key,
    updatedAt: nowMs(),
  });
  flush();
}
