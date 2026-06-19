"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import type { PositionsByIdsResponse } from "@/lib/position-api-types";
import type { PositionRow } from "@/lib/position-row";
import { getPgnTrainingPositionsByIds } from "@/lib/pgn-training-storage";
import { isUuid } from "@/lib/progression-cloud-sync-utils";
import {
  pullProgressionCloudToLocal,
  requestProgressionCloudSync,
} from "@/lib/progression-cloud-sync";
import { trackCleanupStartedEvent } from "@/lib/analytics-events";
import {
  getActiveDueWeakPositionsCount,
  getFixedDueWeakPositionsCount,
  getNextActiveWeakPositions,
  getNextFixedWeakPositions,
  removeWeakPositions,
  type WeakQueueMode,
} from "@/lib/training-spaced-repetition";
import {
  parseReviewDueRouteParams,
  resolveReviewDueSessionSource,
} from "@/lib/review-due-route";

type LoadState =
  | { status: "loading" }
  | { status: "empty"; dueCount: number; queuedCount: number }
  | { status: "error"; message: string }
  | { status: "ready"; dueCount: number; positions: PositionRow[] };

async function fetchOrderedPositionsByIds(ids: string[]): Promise<PositionRow[]> {
  if (!ids.length) return [];
  const databaseIds = ids.filter(isUuid);
  const localIds = ids.filter((id) => !isUuid(id));
  const databasePositions = databaseIds.length
    ? await (async () => {
        const response = await fetch("/api/positions/by-ids", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids: databaseIds }),
        });
        const payload = (await response.json().catch(() => null)) as PositionsByIdsResponse | null;
        if (!response.ok || !payload || "error" in payload) {
          throw new Error(
            payload && "error" in payload ? payload.error : "Could not load review positions.",
          );
        }
        return payload.positions;
      })()
    : [];
  const localPositions = localIds.length
    ? await getPgnTrainingPositionsByIds(localIds).catch((error) => {
        console.warn("[review-lab] failed to load local PGN positions", error);
        return [];
      })
    : [];
  const byId = new Map(
    [...databasePositions, ...localPositions].map((position) => [position.id, position]),
  );
  return ids
    .map((id) => byId.get(id))
    .filter((position): position is PositionRow => Boolean(position));
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

function getQueueCounts(mode: WeakQueueMode): { dueCount: number; queuedIds: string[] } {
  if (mode === "fixed") {
    const queued = getNextFixedWeakPositions(24);
    return {
      dueCount: getFixedDueWeakPositionsCount(),
      queuedIds: queued.map((item) => item.positionId),
    };
  }

  const queued = getNextActiveWeakPositions(24);
  return {
    dueCount: getActiveDueWeakPositionsCount(),
    queuedIds: queued.map((item) => item.positionId),
  };
}

function EmptyShell({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="max-w-3xl mx-auto rounded-xl border border-white/10 bg-[#141414] p-6 sm:p-8">
      <h1 className="text-white text-xl sm:text-2xl font-semibold mb-3">{title}</h1>
      <p className="text-white/70 text-sm sm:text-base mb-6">{body}</p>
      <div className="flex flex-wrap items-center gap-3">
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
  const { limit, mode, source } = parseReviewDueRouteParams(searchParams);
  const reviewSessionSource = resolveReviewDueSessionSource(mode);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const cleanupStartTrackedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        await pullProgressionCloudToLocal();

        const getNextIds = (batchSize: number) => {
          if (mode === "fixed") {
            return uniqueIds(getNextFixedWeakPositions(batchSize).map((item) => item.positionId));
          }
          return uniqueIds(getNextActiveWeakPositions(batchSize).map((item) => item.positionId));
        };

        const queueSnapshot = getQueueCounts(mode);
        const queuedIds = uniqueIds(queueSnapshot.queuedIds);

        if (!queuedIds.length) {
          if (!cancelled) {
            setState({ status: "empty", dueCount: queueSnapshot.dueCount, queuedCount: 0 });
          }
          return;
        }

        let ordered = await fetchOrderedPositionsByIds(queuedIds);
        const matchedIds = new Set(ordered.map((position) => position.id));
        const staleIds = queuedIds.filter((id) => !matchedIds.has(id));

        if (staleIds.length > 0) {
          removeWeakPositions(staleIds);
          requestProgressionCloudSync();
        }

        if (ordered.length < limit) {
          const refreshedIds = getNextIds(Math.max(limit, 24));
          const pendingIds = refreshedIds.filter((id) => !matchedIds.has(id));
          if (pendingIds.length > 0) {
            const fallbackOrdered = await fetchOrderedPositionsByIds(pendingIds);
            ordered = [...ordered, ...fallbackOrdered].slice(0, limit);
          }
        }

        if (cancelled) return;

        if (!ordered.length) {
          setState({
            status: "empty",
            dueCount: queueSnapshot.dueCount,
            queuedCount: 0,
          });
          return;
        }

        const limited = ordered.slice(0, limit);

        if (!cleanupStartTrackedRef.current) {
          cleanupStartTrackedRef.current = true;
          void trackCleanupStartedEvent({
            mode: reviewSessionSource.setId ?? "srs-review-active",
            requestedLimit: limit,
            dueCountAtStart: queueSnapshot.dueCount,
            queueCountAtStart: queuedIds.length,
            source: source ?? "review_lab",
          });
        }

        setState({
          status: "ready",
          dueCount: queueSnapshot.dueCount,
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
  }, [limit, mode, reviewSessionSource, source]);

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
        body={`Could not load spaced-repetition positions: ${state.message}`}
      />
    );
  }

  if (state.status === "empty") {
    const title =
      mode === "fixed" ? "No fixed positions due for retention." : "No active weaknesses ready.";
    const body =
      state.queuedCount > 0
        ? "You have queued positions, but none matched the current dataset yet."
        : mode === "fixed"
          ? "Fix more positions first, then return here for retention runs."
          : "Complete more sets to build your active weakness queue.";
    return <EmptyShell title={title} body={body} />;
  }

  return (
    <QuickPlayClient
      positions={state.positions}
      sessionSource={reviewSessionSource}
    />
  );
}
