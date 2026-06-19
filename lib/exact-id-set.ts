export function resolveOrderedExactItemsById<T extends { id: string }>(
  ids: string[],
  items: T[],
): T[] {
  const requestedIds = ids
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  if (requestedIds.length === 0) return [];
  if (new Set(requestedIds).size !== requestedIds.length) return [];

  const byId = new Map<string, T>();
  for (const item of items) {
    if (byId.has(item.id)) return [];
    byId.set(item.id, item);
  }

  const ordered: T[] = [];
  for (const id of requestedIds) {
    const item = byId.get(id);
    if (!item) return [];
    ordered.push(item);
  }
  return ordered;
}
