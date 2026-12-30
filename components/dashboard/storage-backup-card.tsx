"use client";

import { readActiveProgressionUser } from "@/lib/progression-cloud-sync-metadata";
import { useRef, useState } from "react";
import "@/lib/storage-schemas";
import {
  exportRegisteredStorage,
  importRegisteredStorage,
  prepareStorageImport,
} from "@/lib/storage-registry";
import { emitDashboardTrainingDataRefresh } from "@/lib/dashboard-data-events";

function downloadJson(filename: string, payload: unknown) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function StorageBackupCard() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const [pending, setPending] = useState<{ owner: string | null; data: unknown } | null>(null);

  const handleExport = () => {
    const payload = exportRegisteredStorage();
    if (!payload.entries.length) {
      setStatus("No local history or settings to export yet.");
      return;
    }
    const suffix = new Date(payload.exportedAt).toISOString().slice(0, 10);
    downloadJson(`yourline-backup-${suffix}.json`, payload);
    setStatus("Backup exported.");
  };

  const handleImportClick = () => {
    inputRef.current?.click();
  };

  const handleImportFile = async (file: File) => {
    setPending(null);
    setStatus(null);
    try {
      if (file.size > 10 * 1024 * 1024) throw Error("Choose a backup under 10 MB.");
      const owner = readActiveProgressionUser();
      const parsed: unknown = JSON.parse(await file.text());
      prepareStorageImport(parsed);
      setPending({ owner, data: parsed });
      setStatus(null);
    } catch (error) {
      setStatus(error instanceof Error && !(error instanceof SyntaxError)
        ? error.message : "Could not read this backup.");
    }
  };

  const restore = () => {
    if (!pending || pending.owner !== readActiveProgressionUser()) {
      setPending(null);
      setStatus("Account changed. Choose your backup again.");
      return;
    }
    const result = importRegisteredStorage(pending.data);
    setPending(null);
    setStatus(result.errors.length
      ? result.applied.length
        ? "Some data changed. Check your history and restore a known backup."
        : "Restore failed. Your data is unchanged."
      : "Backup restored.");
    if (result.applied.length) {
      emitDashboardTrainingDataRefresh();
      window.dispatchEvent(new Event("quick-play-settings-change"));
    }
  };

  return (
    <section className="rounded-md border border-white/10 bg-club-panel p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Data safety</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Local backup</h3>
      <p className="mt-2 text-sm text-white/70">
        Save training history, focus plans and training settings. This file excludes imported games,
        reviews and course checkpoints.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleExport}
          className="rounded-md border border-club-300/30 bg-club-500/15 px-3 py-2 text-xs uppercase tracking-[0.08em] text-club-100 hover:bg-club-500/25"
        >
          Export backup
        </button>
        <button
          type="button"
          onClick={handleImportClick}
          className="rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs uppercase tracking-[0.08em] text-white/85 hover:bg-white/10"
        >
          Import backup
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              void handleImportFile(file);
            }
            event.currentTarget.value = "";
          }}
        />
      </div>

      {pending !== null && (
        <div className="mt-4 text-sm text-white/80">
          <p>Replace the matching data in this browser with the backup?</p>
          <div className="mt-3 flex gap-5">
            <button type="button" onClick={() => setPending(null)}>Cancel</button>
            <button type="button" className="font-semibold text-white" onClick={restore}>Restore backup</button>
          </div>
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-white/60">
        Recent games stay in this browser. Older games saved before account separation appear
        when signed out. Clearing site data removes local games and downloads for all users of this browser profile.
      </p>
      {status ? <p role="status" className="mt-3 text-xs text-white/70">{status}</p> : null}
    </section>
  );
}
