import {
  canUseClientStorage,
  removeStorageKey,
  readStorageJson,
  readStorageText,
  writeStorageJson,
} from "@/lib/client-storage";

import { isUuid } from "@/lib/progression-cloud-sync-utils";

const ACTIVE_OWNER = "yourline.progression.active-user.v1";
const SRS_STORAGE_KEY = "yourline.trainingSrs.v1";
const MAX_ACTIVE_ITEMS = 2000;
const MAX_FIXED_ITEMS = 1000;
const TOMBSTONE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export type WeakPositionReview = {
  positionId: string;
  nextReviewAt: number;
  intervalDays: number;
  easeFactor: number;
  attempts: number;
  lastAccuracy: number;
  fingerprintSlug?: string | null;
  deletedAt?: number | null;
  updatedAt: number;
};

type StoragePayload = {
  version: 1;
  items: WeakPositionReview[];
};

export type ReviewOutcome = "good" | "hard" | "again";
export type WeakQueueMode = "active" | "fixed";

let unsavedInMemory = false;
let memoryOwner: string | null = null;
let inMemoryPayload: StoragePayload = {
  version: 1,
  items: [],
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isReviewItem(value: unknown): value is WeakPositionReview {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const hasValidDeletedAt =
    typeof record.deletedAt === "undefined" ||
    record.deletedAt === null ||
    isFiniteNumber(record.deletedAt);
  return (
    typeof record.positionId === "string" &&
    isFiniteNumber(record.nextReviewAt) &&
    isFiniteNumber(record.intervalDays) &&
    isFiniteNumber(record.easeFactor) &&
    isFiniteNumber(record.attempts) &&
    isFiniteNumber(record.lastAccuracy) &&
    hasValidDeletedAt &&
    isFiniteNumber(record.updatedAt)
  );
}

function isPayload(value: unknown): value is StoragePayload {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return record.version === 1 && Array.isArray(record.items) && record.items.every(isReviewItem);
}

function readPayload(): StoragePayload {
  if (!canUseClientStorage()) {
    inMemoryPayload = {
      version: 1,
      items: pruneStoredItems(inMemoryPayload.items),
    };
    return inMemoryPayload;
  }

  const payload = readStorageJson<StoragePayload>(SRS_STORAGE_KEY, {
    fallback: { version: 1, items: [] },
    validate: isPayload,
    clearOnCorrupt: true,
  });
  const normalizedItems = pruneStoredItems(payload.items);
  if (unsavedInMemory && memoryOwner === readStorageText(ACTIVE_OWNER)) {
    // Keep changes made at quota even when storage still contains older rows.
    inMemoryPayload = { version: 1, items: pruneStoredItems([...normalizedItems, ...inMemoryPayload.items]) };
    return inMemoryPayload;
  }
  unsavedInMemory = false;
  inMemoryPayload = {
    version: 1,
    items: normalizedItems,
  };
  return inMemoryPayload;
}

function writePayload(payload: StoragePayload): void {
  const normalizedPayload: StoragePayload = {
    version: 1,
    items: pruneStoredItems(payload.items),
  };
  inMemoryPayload = normalizedPayload;
  memoryOwner = readStorageText(ACTIVE_OWNER);
  if (!canUseClientStorage()) return;
  unsavedInMemory = !writeStorageJson<StoragePayload>(SRS_STORAGE_KEY, normalizedPayload);
}

function toDeletedAtMs(value: number | null | undefined): number | null {
  if (!Number.isFinite(value)) return null;
  const numeric = Number(value);
  return numeric > 0 ? numeric : null;
}

function toUpdatedAtMs(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : Date.now();
}

function isActiveItem(item: WeakPositionReview): boolean {
  return !Number.isFinite(item.deletedAt) || (item.deletedAt ?? 0) <= 0;
}

function isFixedItem(item: WeakPositionReview): boolean {
  // Existing cloud rows use deletedAt for both retention and removal.
  // A retained review has a passing score and a scheduled interval.
  // Reserve zero days for explicit removal (the scheduler always uses >= 0.25).
  return !isActiveItem(item) && item.intervalDays > 0 && item.lastAccuracy >= 85;
}

function normalizeReviewItem(item: WeakPositionReview): WeakPositionReview {
  return {
    ...item,
    positionId: item.positionId.trim(),
    deletedAt: toDeletedAtMs(item.deletedAt),
    updatedAt: toUpdatedAtMs(item.updatedAt),
  };
}

function pruneStoredItems(items: WeakPositionReview[]): WeakPositionReview[] {
  const byPositionId = new Map<string, WeakPositionReview>();
  for (const rawItem of items) {
    const item = normalizeReviewItem(rawItem);
    if (item.positionId.length === 0) continue;
    const existing = byPositionId.get(item.positionId);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      byPositionId.set(item.positionId, item);
    }
  }

  const deduped = [...byPositionId.values()];
  const active = deduped
    .filter(isActiveItem)
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  const deleted = deduped
    .filter((item) => !isActiveItem(item))
    .sort((a, b) => (b.deletedAt ?? b.updatedAt) - (a.deletedAt ?? a.updatedAt));

  return [
    ...active.slice(0, MAX_ACTIVE_ITEMS),
    ...deleted.slice(0, MAX_FIXED_ITEMS),
  ];
}

function applyOutcome(item: WeakPositionReview, outcome: ReviewOutcome): WeakPositionReview {
  const multiplier = outcome === "good" ? 2.5 : outcome === "hard" ? 1.2 : 0.5;
  const easeShift = outcome === "good" ? 0.05 : outcome === "hard" ? 0 : -0.2;
  const nextEase = Math.max(1.3, Math.min(2.8, item.easeFactor + easeShift));
  const rawInterval = Math.max(0.25, item.intervalDays * multiplier * nextEase);
  // A miss must never lengthen an already long retention interval.
  const intervalDays = outcome === "again" ? 0.25
    : outcome === "hard" ? Math.min(1, rawInterval)
    : Math.min(45, rawInterval);
  const now = Date.now();
  return {
    ...item,
    intervalDays,
    easeFactor: nextEase,
    nextReviewAt: now + intervalDays * 24 * 60 * 60 * 1000,
    attempts: item.attempts + 1,
    deletedAt: null,
    updatedAt: now,
  };
}

function outcomeFromAccuracy(accuracy: number): ReviewOutcome {
  if (accuracy >= 85) return "good";
  if (accuracy >= 65) return "hard";
  return "again";
}

export function collectDueByMode(mode: WeakQueueMode, limit: number): WeakPositionReview[] {
  const now = Date.now();
  const cappedLimit = Math.max(1, Math.floor(limit));
  const modeFilter = mode === "active" ? isActiveItem : isFixedItem;
  return readPayload()
    .items
    .filter((item) => modeFilter(item) && item.nextReviewAt <= now)
    .sort((a, b) => a.nextReviewAt - b.nextReviewAt)
    .slice(0, cappedLimit);
}

function collectNextByMode(mode: WeakQueueMode, limit: number): WeakPositionReview[] {
  const now = Date.now();
  const cappedLimit = Math.max(1, Math.floor(limit));
  const modeFilter = mode === "active" ? isActiveItem : isFixedItem;
  const payload = readPayload().items.filter(modeFilter);
  const due = payload.filter((item) => item.nextReviewAt <= now);
  if (due.length >= cappedLimit) return due.slice(0, cappedLimit);
  const upcoming = payload.filter((item) => item.nextReviewAt > now);
  return [...due, ...upcoming].slice(0, cappedLimit);
}

export function readWeakPositionQueue(options?: { includeDeleted?: boolean }): WeakPositionReview[] {
  const includeDeleted = options?.includeDeleted ?? false;
  const items = readPayload().items;
  if (includeDeleted) return items;
  return items.filter(isActiveItem);
}

export function replaceWeakPositionQueue(items: WeakPositionReview[]): void {
  writePayload({
    version: 1,
    items,
  });
}

// Preserve local PGNs and any server-backed changes which have not yet
// been acknowledged. Reuse the legacy import key to retain existing schedules.
const recoveryKey = (owner: string) => "yourline.importReviews.v1." + owner;
export function preserveReviews(owner: string, confirmedAt: number | null) {
  const items = readPayload().items.filter(item =>
    item.positionId.startsWith("pgn-training:") ||
    (isUuid(item.positionId) && (confirmedAt === null || item.updatedAt >= confirmedAt)),
  );
  const persist = () => writeStorageJson<StoragePayload>(recoveryKey(owner), { version: 1, items });
  // At quota retry once the shared active queue has been released.
  return persist() ? null : persist;
}

export function restoreReviews(owner: string): void {
  const saved = readStorageJson<StoragePayload>(recoveryKey(owner), {
    fallback: { version: 1, items: [] }, validate: isPayload, clearOnCorrupt: false,
  });
  const items = saved.items.filter(item =>
    item.positionId.startsWith("pgn-training:") || isUuid(item.positionId),
  );
  if (items.length) replaceWeakPositionQueue([...readPayload().items, ...items]);
}

export function forgetReviews(owner: string): void {
  removeStorageKey(recoveryKey(owner));
}

export function clearWeakPositionQueue(): void {
  writePayload({
    version: 1,
    items: [],
  });
}

export function upsertWeakPosition(params: {
  positionId: string;
  accuracy: number;
  fingerprintSlug?: string | null;
}): void {
  const id = params.positionId.trim();
  if (!id) return;
  const payload = readPayload();
  const existing = payload.items.find((item) => item.positionId === id);
  const outcome: ReviewOutcome =
    params.accuracy >= 85 ? "good" : params.accuracy >= 65 ? "hard" : "again";

  if (existing) {
    const updated = applyOutcome(
      {
        ...existing,
        lastAccuracy: params.accuracy,
        fingerprintSlug: params.fingerprintSlug ?? existing.fingerprintSlug ?? null,
        deletedAt: null,
      },
      outcome,
    );
    writePayload({
      version: 1,
      items: payload.items.map((item) => (item.positionId === id ? updated : item)),
    });
    return;
  }

  const seed: WeakPositionReview = {
    positionId: id,
    nextReviewAt: Date.now() + 12 * 60 * 60 * 1000,
    intervalDays: 0.5,
    easeFactor: 1.7,
    attempts: 0,
    lastAccuracy: params.accuracy,
    fingerprintSlug: params.fingerprintSlug ?? null,
    deletedAt: null,
    updatedAt: Date.now(),
  };
  const updated = applyOutcome(seed, outcome);
  writePayload({
    version: 1,
    items: [updated, ...payload.items.filter((item) => item.positionId !== id)],
  });
}

export function markWeakPositionOutcome(positionId: string, outcome: ReviewOutcome): void {
  const id = positionId.trim();
  if (!id) return;
  const payload = readPayload();
  const existing = payload.items.find((item) => item.positionId === id);
  if (!existing) return;
  const updated = applyOutcome(existing, outcome);
  writePayload({
    version: 1,
    items: payload.items.map((item) => (item.positionId === id ? updated : item)),
  });
}

export function removeWeakPosition(positionId: string): void {
  removeWeakPositions([positionId]);
}

export function removeWeakPositions(positionIds: string[]): number {
  if (!positionIds.length) return 0;
  const idSet = new Set(
    positionIds
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  );
  if (idSet.size === 0) return 0;
  const payload = readPayload();
  const now = Date.now();
  let removed = 0;
  const nextItems = payload.items.map((item) => {
    if (!idSet.has(item.positionId)) return item;
    if (!isActiveItem(item) && !isFixedItem(item)) return item;
    removed += 1;
    return {
      ...item,
      intervalDays: 0,
      deletedAt: now,
      updatedAt: now,
    };
  });
  if (removed === 0) return 0;
  writePayload({
    version: 1,
    items: nextItems,
  });
  return removed;
}

export function getDueWeakPositions(limit = 8): WeakPositionReview[] {
  return collectDueByMode("active", limit);
}

export function getDueWeakPositionsCount(): number {
  return getActiveDueWeakPositionsCount();
}

export function getNextWeakPositions(limit = 8): WeakPositionReview[] {
  return getNextActiveWeakPositions(limit);
}

export function getQueuedWeakPositionsCount(): number {
  return getActiveWeakPositionsCount();
}

export function getActiveWeakPositionsCount(): number {
  return readPayload().items.filter(isActiveItem).length;
}

export function getFixedWeakPositionsCount(): number {
  return readPayload().items.filter(isFixedItem).length;
}

export function getActiveDueWeakPositionsCount(): number {
  const now = Date.now();
  return readPayload().items.filter((item) => isActiveItem(item) && item.nextReviewAt <= now).length;
}

export function getFixedDueWeakPositionsCount(): number {
  const now = Date.now();
  return readPayload().items.filter((item) => isFixedItem(item) && item.nextReviewAt <= now).length;
}

export function getNextActiveWeakPositions(limit = 8): WeakPositionReview[] {
  return collectNextByMode("active", limit);
}

export function getNextFixedWeakPositions(limit = 8): WeakPositionReview[] {
  return collectNextByMode("fixed", limit);
}

export function recordReviewOutcome(params: {
  positionId: string;
  queueMode: WeakQueueMode;
  accuracy: number;
}): void {
  const id = params.positionId.trim();
  if (!id) return;
  const payload = readPayload();
  const existing = payload.items.find((item) => item.positionId === id);
  if (!existing) return;

  const now = Date.now();
  if (!Number.isFinite(params.accuracy)) return;
  if (params.queueMode === "fixed" ? !isFixedItem(existing) : !isActiveItem(existing)) return;
  const accuracy = Math.max(0, Math.min(100, params.accuracy));
  const outcome = outcomeFromAccuracy(accuracy);
  const updatedBase = applyOutcome(
    {
      ...existing,
      lastAccuracy: accuracy,
    },
    outcome,
  );

  let updated: WeakPositionReview = {
    ...updatedBase,
    updatedAt: now,
  };

  if (params.queueMode === "active") {
    if (accuracy >= 85) {
      // Mark as fixed while keeping its future retention schedule.
      updated = {
        ...updated,
        deletedAt: now,
      };
    } else {
      updated = {
        ...updated,
        deletedAt: null,
      };
    }
  } else {
    if (accuracy >= 85) {
      // Keep fixed and push retention forward.
      updated = {
        ...updated,
        deletedAt: Number.isFinite(existing.deletedAt) && (existing.deletedAt ?? 0) > 0 ? existing.deletedAt : now,
      };
    } else {
      // Re-open quickly into active queue.
      const reopenInterval = accuracy >= 65 ? Math.min(updated.intervalDays, 1) : 0.25;
      updated = {
        ...updated,
        intervalDays: reopenInterval,
        nextReviewAt: now + reopenInterval * 24 * 60 * 60 * 1000,
        deletedAt: null,
      };
    }
  }

  writePayload({
    version: 1,
    items: payload.items.map((item) => (item.positionId === id ? updated : item)),
  });
}

export function purgeWeakPositionTombstones(maxAgeMs = TOMBSTONE_RETENTION_MS): number {
  const payload = readPayload();
  const now = Date.now();
  const nextItems = payload.items.filter((item) => {
    if (isActiveItem(item) || isFixedItem(item)) return true;
    const deletedAt = toDeletedAtMs(item.deletedAt);
    if (deletedAt === null) return true;
    return now - deletedAt <= maxAgeMs;
  });

  const removed = payload.items.length - nextItems.length;
  if (removed <= 0) return 0;
  writePayload({
    version: 1,
    items: nextItems,
  });
  return removed;
}
