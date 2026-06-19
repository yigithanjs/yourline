"use client";

import { useRef, useState } from "react";
import "@/lib/storage-schemas";
import {
  exportRegisteredStorage,
  importRegisteredStorage,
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

  const handleExport = () => {
    const payload = exportRegisteredStorage();
    const suffix = new Date(payload.exportedAt).toISOString().slice(0, 10);
    downloadJson(`yourline-backup-${suffix}.json`, payload);
    setStatus("Backup exported.");
  };

  const handleImportClick = () => {
    inputRef.current?.click();
  };

  const handleImportFile = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as unknown;
      const result = importRegisteredStorage(parsed);
      if (result.errors.length > 0) {
        setStatus(`Import partial: ${result.applied.length} applied, ${result.errors.length} failed.`);
        emitDashboardTrainingDataRefresh();
        return;
      }
      setStatus(`Import complete: ${result.applied.length} store(s) restored.`);
      emitDashboardTrainingDataRefresh();
      window.dispatchEvent(new Event("quick-play-settings-change"));
    } catch {
      setStatus("Import failed: invalid backup file.");
    }
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-[#151515] p-5 sm:p-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/60">Data safety</p>
      <h3 className="mt-1 text-white text-lg font-semibold">Backup and restore local progress</h3>
      <p className="mt-2 text-sm text-white/70">
        Export your local training history, focus plans, and settings as JSON.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={handleExport}
          className="rounded-md border border-emerald-300/30 bg-emerald-500/15 px-3 py-2 text-xs uppercase tracking-[0.08em] text-emerald-100 hover:bg-emerald-500/25"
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

      {status ? <p className="mt-3 text-xs text-white/70">{status}</p> : null}
    </section>
  );
}
