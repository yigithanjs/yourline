"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import { loadPositionsByIds } from "@/lib/api/positions-client";
import type { PositionRow } from "@/lib/position-row";
import { getPgnTrainingPositionsByIds } from "@/lib/pgn-training-storage";
import { loadDueReviewPack } from "@/lib/review-pack";
import { pullProgressionCloudToLocal } from "@/lib/progression-cloud-sync";
import { collectDueByMode } from "@/lib/training-spaced-repetition";
import {
  parseReviewDueRouteParams,
  resolveReviewDueSessionSource,
} from "@/lib/review-due-route";

type LoadState =
  | { status: "loading" }
  | { status: "empty"; dueCount: number; queuedCount: number }
  | { status: "error"; message: string }
  | { status: "ready"; dueCount: number; positions: PositionRow[] };

function EmptyShell({
  title,
  body,
  retry,
}: {
  title: string;
  body: string;
  retry?: () => void;
}) {
  return (
    <div className="max-w-3xl mx-auto rounded-xl border border-white/10 bg-[#141414] p-6 sm:p-8">
      <h1 className="text-white text-xl sm:text-2xl font-semibold mb-3">{title}</h1>
      <p className="text-white/70 text-sm sm:text-base mb-6">{body}</p>
      <div className="flex flex-wrap items-center gap-3">
        {retry && <button type="button" className="rounded-md border border-white/25 px-4 py-2" onClick={retry}>Retry</button>}
        <Link
          href="/train/quick-play"
          className="inline-flex items-center justify-center rounded-md border border-emerald-300/20 bg-emerald-500/15 px-4 py-2 text-sm text-emerald-100 hover:bg-emerald-500/20"
        >
          Start Quick Play
        </Link>
        <Link
          href="/review-lab"
          className="inline-flex items-center justify-center rounded-md border border-white/15 px-4 py-2 text-sm text-white/85 hover:bg-white/5"
        >
          Back to Review Lab
        </Link>
      </div>
    </div>
  );
}

export function ReviewDueTrainClient() {
  const searchParams = useSearchParams();
  const { limit, mode } = parseReviewDueRouteParams(searchParams);
  const reviewSessionSource = resolveReviewDueSessionSource(mode);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setState({ status: "loading" });
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        // Local games remain usable during an outage. Never infer that a
        // missing source was removed or successfully reviewed.
        let offline = false;
        try {
          await pullProgressionCloudToLocal();
        } catch {
          offline = true;
        }
        if (cancelled) return;
        const ids = collectDueByMode(mode, 3000).map((item) => item.positionId);
        const ordered = await loadDueReviewPack({
          ids, limit, loadDatabase: loadPositionsByIds, loadLocal: getPgnTrainingPositionsByIds,
          cancelled: () => cancelled,
        });
        if (cancelled) return;
        if (offline && !ids.length) throw new Error("Sync unavailable. Please retry.");
        if (!ordered.length) {
          setState({ status: "empty", dueCount: ids.length, queuedCount: ids.length });
          return;
        }

        const limited = ordered.slice(0, limit);

        setState({
          status: "ready",
          dueCount: ids.length,
          positions: limited,
        });
      } catch (error) {
        if (!cancelled) {
          setState({
            status: "error",
            message: error instanceof Error ? error.message : "Unknown error",
          });
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [limit, mode, attempt]);

  if (state.status === "loading") {
    return (
      <div className="w-full flex items-center justify-center min-h-[400px]">
        <div className="text-white/60 text-sm">Loading review queue...</div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <EmptyShell
        title="Review load failed"
        retry={retry}
        body={`Could not load spaced-repetition positions: ${state.message}`}
      />
    );
  }

  if (state.status === "empty") {
    const title =
      mode === "fixed" ? "No fixed positions due for retention." : "No active weaknesses ready.";
    const body =
      state.queuedCount > 0
        ? "Your reviews are saved. Retry when connected or open the browser where you imported the games."
        : mode === "fixed"
          ? "You’re caught up on retention reviews."
          : "You’re caught up. Come back when the next review is due.";
    return <EmptyShell retry={state.queuedCount ? retry : undefined} title={state.queuedCount ? "Positions temporarily unavailable" : title} body={body} />;
  }

  return (
    <QuickPlayClient
      positions={state.positions}
      sessionSource={reviewSessionSource}
    />
  );
}
