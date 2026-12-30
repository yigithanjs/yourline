"use client";

import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "@/lib/client-error-reporting";

function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  // webpack ChunkLoadError name
  if (error.name === "ChunkLoadError") return true;
  // Fallback: message pattern used by webpack and Next.js
  const msg = error.message ?? "";
  return (
    msg.includes("Loading chunk") ||
    msg.includes("ChunkLoadError") ||
    msg.includes("Failed to fetch dynamically imported module")
  );
}

export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // ChunkLoadError means JS chunks from a previous deployment are gone.
  // A hard reload fetches the current deployment's chunks.
  useEffect(() => {
    if (isChunkLoadError(error)) {
      window.location.reload();
      return;
    }
    reportClientError("route", error);
  }, [error]);

  if (isChunkLoadError(error)) {
    return (
      <div className="club clubLegal min-h-svh w-full flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-club-panel p-6 sm:p-8">
          <p className="text-[11px] uppercase tracking-[0.12em] text-amber-200/75">
            Refreshing
          </p>
          <h1 className="mt-2 text-white text-xl sm:text-2xl font-semibold">
            Reloading page
          </h1>
          <p className="mt-3 text-sm text-white/70">
            A newer version of yourline is available. Reloading now...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="club clubLegal min-h-svh w-full flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-club-panel p-6 sm:p-8">
        <p className="text-[11px] uppercase tracking-[0.12em] text-rose-200/75">Runtime error</p>
        <h1 className="mt-2 text-white text-xl sm:text-2xl font-semibold">
          Something went wrong
        </h1>
        <p className="mt-3 text-sm text-white/70">
          The page failed to render. You can retry safely.
        </p>
        {process.env.NODE_ENV !== "production" && error?.message ? (
          <pre className="mt-4 whitespace-pre-wrap rounded-md border border-white/10 bg-black/30 p-3 text-xs text-rose-100/80">
            {error.message}
          </pre>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center justify-center rounded-full border border-white/15 bg-club-600 px-4 py-2 text-sm text-white hover:bg-club-700"
          >
            Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-md border border-white/15 px-4 py-2 text-sm text-white/85 hover:bg-white/5"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
