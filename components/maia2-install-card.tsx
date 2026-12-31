"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Brain, CheckCircle2, Download, X } from "lucide-react";

import {
  areMaia2BrowserAssetsAvailable,
  installMaia2BrowserAssets,
  isMaia2BrowserModelCached,
  type Maia2InstallProgress,
} from "@/lib/maia2/maia2-browser-engine";

const MAIA2_INSTALL_CARD_DISMISSED_KEY = "yourline.maia2InstallCard.dismissedInstalled.v1";
const MAIA2_INSTALL_PROMPT_DISMISSED_KEY = "yourline.maia2InstallCard.dismissedPrompt.v1";

function readStorageFlag(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeStorageFlag(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Ignore localStorage failures.
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatMaiaInstallProgress(progress: Maia2InstallProgress | null): string {
  if (!progress) return "Ready to install";
  if (progress.phase === "checking") return "Checking local cache...";
  if (progress.phase === "downloading-model") {
    const total = progress.totalBytes ? ` / ${formatBytes(progress.totalBytes)}` : "";
    return `Downloading Maia model ${formatBytes(progress.loadedBytes)}${total}`;
  }
  if (progress.phase === "caching-model") return "Saving Maia for future sessions...";
  if (progress.phase === "warming-runtime") return "Preparing browser runtime...";
  if (progress.phase === "verifying") return "Verifying Maia-3...";
  return "Maia-3 is ready";
}

function resolveMaiaInstallProgressPercent(
  progress: Maia2InstallProgress | null,
  pending: boolean,
  ready: boolean,
): number {
  if (ready || progress?.phase === "ready") return 100;
  if (!progress) return pending ? 4 : 0;
  if (progress.phase === "checking") return 4;
  if (progress.phase === "downloading-model") {
    if (!progress.totalBytes) return pending ? 12 : 6;
    const downloadRatio = Math.max(
      0,
      Math.min(1, progress.loadedBytes / progress.totalBytes),
    );
    return Math.round(6 + downloadRatio * 80);
  }
  if (progress.phase === "caching-model") return 89;
  if (progress.phase === "warming-runtime") return 95;
  if (progress.phase === "verifying") return 98;
  return 100;
}

type Maia2InstallCardProps = {
  variant?: "floating" | "inline";
  visible?: boolean;
  respectDismissal?: boolean;
  allowDismiss?: boolean;
  title?: string;
  description?: string;
  className?: string;
  onInstalled?: () => void;
};

export function Maia2InstallCard({
  variant = "floating",
  visible = true,
  respectDismissal = variant === "floating",
  allowDismiss = variant === "floating",
  title = "Maia-3 opponent",
  description = "Maia predicts human replies after you leave the game line. Install it in this browser or choose Stockfish during training. Setup is about 24 MB including the runtime.",
  className = "",
  onInstalled,
}: Maia2InstallCardProps) {
  const [progress, setProgress] = useState<Maia2InstallProgress | null>(null);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const assetsAvailable = areMaia2BrowserAssetsAvailable();

  useEffect(() => {
    let cancelled = false;
    const checkCached = async () => {
      if (!assetsAvailable) {
        if (!cancelled) {
          setReady(false);
          setHydrated(true);
        }
        return;
      }

      const installedDismissed = readStorageFlag(MAIA2_INSTALL_CARD_DISMISSED_KEY);
      const promptDismissed = readStorageFlag(MAIA2_INSTALL_PROMPT_DISMISSED_KEY);
      let cached = false;
      try {
        cached = await isMaia2BrowserModelCached();
      } catch {
        cached = false;
      }
      if (cancelled) return;
      setReady(cached);
      setDismissed(
        respectDismissal && (cached ? installedDismissed : promptDismissed),
      );
      if (cached) {
        setProgress({ phase: "ready", loadedBytes: 0, totalBytes: null });
      } else if (installedDismissed) {
        try {
          window.localStorage.removeItem(MAIA2_INSTALL_CARD_DISMISSED_KEY);
        } catch {
          // Ignore localStorage failures.
        }
      }
      setHydrated(true);
    };
    void checkCached();
    return () => {
      cancelled = true;
    };
  }, [assetsAvailable, respectDismissal]);

  const progressPercent = useMemo(() => {
    return resolveMaiaInstallProgressPercent(progress, pending, ready);
  }, [pending, progress, ready]);

  const install = useCallback(async () => {
    setPending(true);
    setError(null);
    try {
      await installMaia2BrowserAssets(setProgress);
      setReady(true);
      onInstalled?.();
    } catch (installError) {
      setReady(false);
      setError(
        installError instanceof Error
          ? installError.message
          : "Maia-3 could not be installed in this browser.",
      );
    } finally {
      setPending(false);
    }
  }, [onInstalled]);

  if (!visible || !hydrated || dismissed || !assetsAvailable) return null;

  const dismiss = () => {
    if (ready) {
      writeStorageFlag(MAIA2_INSTALL_CARD_DISMISSED_KEY);
    } else if (respectDismissal) {
      writeStorageFlag(MAIA2_INSTALL_PROMPT_DISMISSED_KEY);
    }
    setDismissed(true);
  };
  const containerClass =
    variant === "inline"
      ? `rounded-lg border border-amber-300/25 bg-amber-500/10 p-4 text-amber-50 ${className}`
      : `fixed bottom-4 right-4 z-50 w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-amber-300/25 bg-[#181711]/95 p-4 text-amber-50 shadow-[0_18px_60px_rgba(0,0,0,0.38)] backdrop-blur ${className}`;

  return (
    <aside className={containerClass}>
      <div className="flex items-start gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-300 text-club-950">
          {ready ? <CheckCircle2 size={18} /> : <Brain size={18} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-black">{title}</p>
              <p className="mt-1 text-xs font-semibold leading-5 text-amber-50/70">
                {description}{" "}<a className="underline" href="https://github.com/yigithanjs/yourline/blob/main/docs/maia3.md" target="_blank" rel="noreferrer">Source and license</a>
              </p>
            </div>
            {allowDismiss ? (
              <button
                type="button"
                onClick={dismiss}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-amber-50/55 transition hover:bg-white/10 hover:text-amber-50"
                aria-label="Hide Maia-3 setup"
              >
                <X size={15} />
              </button>
            ) : null}
          </div>

          {(progress || pending || ready) && (
            <div className="mt-3">
              <div className="h-2 overflow-hidden rounded-full bg-black/35">
                <div
                  className="h-full rounded-full bg-amber-300 transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <p className="mt-2 text-xs font-bold text-amber-50/70">
                {formatMaiaInstallProgress(progress)}
              </p>
            </div>
          )}

          {error && (
            <p className="mt-3 rounded-lg border border-red-300/25 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-100">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => void install()}
            disabled={pending || ready}
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-xl bg-amber-300 px-3 text-xs font-black text-club-950 shadow-[0_4px_0_rgba(180,83,9,0.32)] transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none"
          >
            <Download size={15} />
            {ready ? "Installed" : pending ? "Installing..." : "Install Maia-3"}
          </button>
        </div>
      </div>
    </aside>
  );
}
