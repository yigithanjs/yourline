"use client";
import { useEffect, useState } from "react";
import { subscribeToAuthState } from "@/lib/auth/browser-client";
import { pullProgress, pushProgress } from "@/lib/api/course-client";
import { hasEnvVars } from "@/lib/utils";
import { mergeProgress, remember, type Account, type Catalog, type Progress } from "@/lib/course/progress";

function send(owner: string, row: Progress) {
  // Local high-water marks are retried on the next sync, including after offline play.
  void pushProgress(owner, row).catch(() => {});
}

export function useCourseProgress(catalog: Catalog | null) {
  const [owner, setOwner] = useState<Account | undefined>(hasEnvVars ? undefined : null);
  const [snapshot, setSnapshot] = useState<{
    owner: Account; catalog: Catalog; rows: Record<string, Progress>;
  }>();
  useEffect(() => {
    if (!hasEnvVars) return;
    const auth = subscribeToAuthState((_, session) => setOwner(session?.user.id ?? null));
    return () => auth.unsubscribe();
  }, []);
  useEffect(() => {
    if (!catalog || owner === undefined) return;
    let disposed = false;
    let generation = 0;
    async function sync(account: Account, lessons: Catalog) {
      const request = ++generation;
      const rows = account ? await pullProgress(account).catch(() => null) : [];
      if (disposed || request !== generation) return;
      const merged = mergeProgress(account, lessons, rows ?? [], row => {
        if (account && rows) send(account, row);
      });
      setSnapshot({ owner: account, catalog: lessons, rows: merged });
    }
    const refresh = () => void sync(owner, catalog);
    // A second tab can complete a scene without changing focus. Read only
    // this owner's local checkpoints and avoid a new cloud request per move.
    const onStorage = (event: StorageEvent) => {
      if (!event.key?.startsWith("yourline.course.v2:" + (owner ?? "guest") + ":")) return;
      const rows = mergeProgress(owner, catalog, [], () => {});
      setSnapshot({ owner, catalog, rows });
    };
    refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [owner, catalog]);

  if (!snapshot || snapshot.owner !== owner || snapshot.catalog !== catalog) return null;
  return {
    owner,
    rows: snapshot.rows,
    report(row: Progress) {
      const persisted = remember(owner, row);
      if (owner) send(owner, persisted);
    }
  };
}
