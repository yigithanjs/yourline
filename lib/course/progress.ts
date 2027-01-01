// Checkpoints from the original 15-scene guest lesson.
const legacyCheckpoints = { lesson: 9, end: 15 };

export type Progress = { lesson: string; revision: number; reached: number; total: number };
export type Catalog = Record<string, number>;
export type Account = string | null;
const key = (owner: Account, lesson: string, revision: number) =>
  `yourline.course.v2:${owner ?? "guest"}:${lesson}:${revision}`;

function legacy(lesson: string, revision: number): Progress | undefined {
  // Old unscoped records have no verified owner. Never upload them to a login.
  if (lesson !== "philidor" || revision !== 1) return;
  const total = legacyCheckpoints.end;
  let reached = Number(localStorage.getItem("yourline.course.philidor"));
  if (!Number.isInteger(reached) || reached > total || reached < 0) reached = 0;
  try {
    const stages = JSON.parse(localStorage.getItem("yourline.archive.philidor.v1") || "[]");
    if (Array.isArray(stages)) Object.entries(legacyCheckpoints).forEach(([name, count]) => {
      if (stages.includes(name)) reached = Math.max(reached, count);
    });
  } catch {}
  if (reached) return { lesson, revision, total, reached };
}

export function saved(owner: Account, lesson: string, revision: number): Progress | undefined {
  try {
    const row = JSON.parse(localStorage.getItem(key(owner, lesson, revision)) || "null");
    if (row?.lesson === lesson && row.revision === revision &&
      Number.isInteger(row.total) && row.total <= 100 && Number.isInteger(row.reached) &&
      row.reached > 0 && row.reached <= row.total) return row;
  } catch {}
  if (!owner) {
    try { return legacy(lesson, revision); } catch {}
  }
}

export function remember(owner: Account, row: Progress) {
  const current = saved(owner, row.lesson, row.revision);
  if (current && current.reached >= row.reached) return current;
  try { localStorage.setItem(key(owner, row.lesson, row.revision), JSON.stringify(row)); } catch {}
  return row;
}

export function mergeProgress(owner: Account, catalog: Catalog, remote: Progress[], upload: (row: Progress) => void) {
  const result: Record<string, Progress> = {};
  for (const [lesson, revision] of Object.entries(catalog)) {
    const cloud = remote.find(r => r.lesson === lesson && r.revision === revision);
    const row = cloud ? remember(owner, cloud) : saved(owner, lesson, revision);
    if (!row) continue;
    result[lesson] = row;
    if (owner && row.reached > (cloud?.reached ?? 0)) upload(row);
  }
  return result;
}

export function resume(row: Progress | undefined, total: number) {
  return row && row.total === total && row.reached < total ? row.reached : 0;
}
