import { isUuid } from "@/lib/progression-cloud-sync-utils";
import type { PositionRow } from "@/lib/position-row";

type Loader = (ids: string[]) => Promise<PositionRow[]>;

// Resolve device and cloud positions independently, preserving the due order.
// A failed read must never mutate progress or mark a weakness as repaired.
export async function loadDueReviewPack({
  ids, limit, loadDatabase, loadLocal, cancelled,
}: {
  ids: string[];
  limit: number;
  loadDatabase: Loader;
  loadLocal: Loader;
  cancelled: () => boolean;
}): Promise<PositionRow[]> {
  if (limit <= 0 || cancelled()) return [];
  const uniqueIds = [...new Set(ids)];
  const byId = new Map<string, PositionRow>();
  const local = uniqueIds.filter((id) => !isUuid(id));
  if (local.length) {
    const rows = await loadLocal(local).catch(() => []);
    for (const row of rows) byId.set(row.id, row);
  }
  let databaseFailed = false;
  const result: PositionRow[] = [];
  for (let offset = 0; offset < uniqueIds.length && result.length < limit; offset += 100) {
    if (cancelled()) return [];
    const batch = uniqueIds.slice(offset, offset + 100);
    const database = batch.filter(isUuid);
    if (database.length && !databaseFailed) {
      try {
        for (const row of await loadDatabase(database)) byId.set(row.id, row);
      } catch {
        databaseFailed = true;
      }
    }
    if (cancelled()) return [];
    for (const id of batch) {
      const row = byId.get(id);
      if (row) result.push(row);
      if (result.length === limit) break;
    }
  }
  return result;
}
