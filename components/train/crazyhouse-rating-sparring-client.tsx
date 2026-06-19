"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useModeBriefDisclosure } from "@/components/mode-brief";
import { CrazyhouseRatingSparringSession } from "@/components/train/crazyhouse-rating-sparring-session";
import { RatingSparringSetupView } from "@/components/train/rating-sparring-setup-view";
import type { CrazyhouseRatingSparringGameMetadata } from "@/lib/crazyhouse-rating-sparring";
import { readBrowserSessionUser } from "@/lib/browser-auth-session";
import {
  RATING_SPARRING_BUCKETS,
  resolveRatingSparringGoal,
} from "@/lib/rating-sparring-progress";
import { resolvePreferredRatingSparringSide } from "@/lib/rating-sparring-train-side";
import {
  createEmptyVariantRatingSparringProgress,
  readVariantRatingSparringProgress,
  type VariantRatingSparringProgress,
} from "@/lib/variants/variant-rating-sparring-progress";
import { syncVariantRatingSparringProgressWithCloud } from "@/lib/variants/variant-rating-sparring-cloud-progress";
import { useFairyStockfishPreload } from "@/lib/variants/use-fairy-stockfish-preload";
import {
  buildCrazyhouseRatingSparringSet,
  type CrazyhouseRatingSparringSet,
} from "@/lib/variants/crazyhouse-rating-sparring-set";
import {
  deleteVariantRatingSparringSet,
  listRecentVariantRatingSparringSets,
  saveVariantRatingSparringSet,
} from "@/lib/variants/variant-rating-sparring-storage";

const CRAZYHOUSE_SELECTED_BUCKET_KEY = "yourline.ratingSparring.crazyhouseSelectedBucket.v1";
const MAX_GAME_PREPARATION_ATTEMPTS = 4;

type CrazyhouseSetupStatus = "idle" | "finding" | "ready" | "loading" | "error";

function isCrazyhouseMetadata(value: unknown): value is CrazyhouseRatingSparringGameMetadata {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    row.variant === "crazyhouse" &&
    typeof row.sampledUsername === "string" &&
    typeof row.sampledBucket === "number" &&
    typeof row.sampledRating === "number" &&
    (row.trainSide === "white" || row.trainSide === "black") &&
    typeof row.white === "string" &&
    typeof row.black === "string" &&
    typeof row.whiteRating === "number" &&
    typeof row.blackRating === "number"
  );
}

function readStoredBucket(): number {
  try {
    const bucket = Number(window.localStorage.getItem(CRAZYHOUSE_SELECTED_BUCKET_KEY));
    return RATING_SPARRING_BUCKETS.includes(bucket) ? bucket : 1500;
  } catch {
    return 1500;
  }
}

export function CrazyhouseRatingSparringClient() {
  const ratingBrief = useModeBriefDisclosure("Rating Sparring Crazyhouse");
  const [bucket, setBucket] = useState(1500);
  const [trainAs, setTrainAs] = useState<"white" | "black">("white");
  const [pgn, setPgn] = useState("");
  const [game, setGame] = useState<CrazyhouseRatingSparringGameMetadata | null>(null);
  const [preparedSet, setPreparedSet] = useState<CrazyhouseRatingSparringSet | null>(null);
  const [activeSet, setActiveSet] = useState<CrazyhouseRatingSparringSet | null>(null);
  const [recentSets, setRecentSets] = useState<CrazyhouseRatingSparringSet[]>([]);
  const [status, setStatus] = useState<CrazyhouseSetupStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [recentOpen, setRecentOpen] = useState(false);
  const [bucketHydrated, setBucketHydrated] = useState(false);
  const [progress, setProgress] = useState<VariantRatingSparringProgress>(() =>
    createEmptyVariantRatingSparringProgress("crazyhouse", 1500),
  );
  const busy = status === "finding" || status === "loading";
  const currentGoal = resolveRatingSparringGoal(progress.outplayed);
  const selectedProgress = useMemo(
    () => Math.min(100, Math.round((progress.outplayed / currentGoal) * 100)),
    [currentGoal, progress.outplayed],
  );
  useFairyStockfishPreload("crazyhouse", Boolean(preparedSet || activeSet));

  useEffect(() => {
    let active = true;
    const storedBucket = readStoredBucket();
    setBucket(storedBucket);
    setProgress(readVariantRatingSparringProgress("crazyhouse", storedBucket));
    setBucketHydrated(true);
    void syncVariantRatingSparringProgressWithCloud("crazyhouse").then(() => {
      if (!active) return;
      setProgress(readVariantRatingSparringProgress("crazyhouse", storedBucket));
    });
    return () => {
      active = false;
    };
  }, []);

  const loadRecentSets = useCallback(async () => {
    try {
      setRecentSets(await listRecentVariantRatingSparringSets<CrazyhouseRatingSparringSet>("crazyhouse", 12));
    } catch {
      setRecentSets([]);
    }
  }, []);

  useEffect(() => {
    void loadRecentSets();
  }, [loadRecentSets]);

  useEffect(() => {
    if (!bucketHydrated) return;
    setProgress(readVariantRatingSparringProgress("crazyhouse", bucket));
    try {
      window.localStorage.setItem(CRAZYHOUSE_SELECTED_BUCKET_KEY, String(bucket));
    } catch {
      // Best-effort preference.
    }
  }, [bucket, bucketHydrated]);

  const clearGame = useCallback(() => {
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    setMessage(null);
    setStatus("idle");
  }, []);

  const prepareGame = useCallback((
    metadata: CrazyhouseRatingSparringGameMetadata,
    sourcePgn: string,
    side: "white" | "black",
  ) => buildCrazyhouseRatingSparringSet({
    metadata: { ...metadata, trainSide: side },
    pgn: sourcePgn,
  }), []);

  const fetchGame = useCallback(async () => {
    setStatus("finding");
    setMessage(null);
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    try {
      for (let attempt = 0; attempt < MAX_GAME_PREPARATION_ATTEMPTS; attempt += 1) {
        const params = new URLSearchParams({ bucket: String(bucket), trainAs: "either" });
        const response = await fetch(`/api/lichess/rating-sparring/crazyhouse?${params.toString()}`);
        const payload = (await response.json()) as {
          error?: unknown;
          metadata?: unknown;
          pgn?: unknown;
        };
        if (!response.ok) continue;
        if (typeof payload.pgn !== "string" || !payload.pgn.trim()) continue;
        if (!isCrazyhouseMetadata(payload.metadata)) continue;
        try {
          const preferredSide = resolvePreferredRatingSparringSide(
            payload.metadata.result,
            payload.metadata.trainSide,
          );
          const set = await prepareGame(payload.metadata, payload.pgn, preferredSide);
          const metadata = { ...payload.metadata, trainSide: preferredSide };
          setPgn(payload.pgn);
          setGame(metadata);
          setPreparedSet(set);
          setTrainAs(preferredSide);
          setStatus("ready");
          return;
        } catch {
          // Try another recent game when this one cannot produce four legal moments.
        }
      }
      throw new Error("Could not find an Crazyhouse game with 4 playable positions. Try again.");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not load an Crazyhouse game.");
    }
  }, [bucket, prepareGame]);

  const changeTrainAs = useCallback(async (side: "white" | "black") => {
    setTrainAs(side);
    if (!game || !pgn) return;
    setStatus("finding");
    setMessage(null);
    setGame(null);
    setPreparedSet(null);
    try {
      const set = await prepareGame(game, pgn, side);
      setGame({ ...game, trainSide: side });
      setPreparedSet(set);
      setStatus("ready");
    } catch {
      setPgn("");
      setStatus("error");
      setMessage(`This game does not contain 4 playable ${side} Crazyhouse positions. Get another game.`);
    }
  }, [game, pgn, prepareGame]);

  const startSession = useCallback(async () => {
    const user = await readBrowserSessionUser();
    if (!user) {
      window.location.href = `/auth/login?next=${encodeURIComponent("/train/rating-sparring/crazyhouse")}`;
      return;
    }
    if (!game || !pgn || !preparedSet) {
      setMessage("Get an Crazyhouse game first.");
      return;
    }
    setStatus("loading");
    setMessage(null);
    try {
      await saveVariantRatingSparringSet("crazyhouse", preparedSet);
      setActiveSet(preparedSet);
      setStatus("ready");
      void loadRecentSets();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not save the Crazyhouse set.");
    }
  }, [game, loadRecentSets, pgn, preparedSet]);

  if (activeSet) {
    return (
      <CrazyhouseRatingSparringSession
        set={activeSet}
        initialProgress={progress}
        onExit={() => {
          setProgress(readVariantRatingSparringProgress("crazyhouse", bucket));
          setActiveSet(null);
          clearGame();
        }}
      />
    );
  }

  const progressTooltip = `Crazyhouse ${bucket}: ${progress.outplayed} resilience points of ${currentGoal}.`;

  return (
    <RatingSparringSetupView
      activeVariant="crazyhouse"
      briefDismissed={ratingBrief.dismissed}
      briefText="Pick a rating band, play your own lines from real Crazyhouse games, and compare them with the original player."
      briefTitle="Crazyhouse Rating Sparring"
      bucket={bucket}
      busy={busy}
      game={game}
      getGamePending={status === "finding"}
      message={message}
      onBucketChange={(nextBucket) => {
        setBucket(nextBucket);
        clearGame();
      }}
      onDismissBrief={ratingBrief.dismiss}
      onGetGame={() => void fetchGame()}
      onRestoreBrief={ratingBrief.restore}
      onStart={() => void startSession()}
      onToggleRecent={() => setRecentOpen((current) => !current)}
      onTrainAsChange={(side) => void changeTrainAs(side)}
      progressCurrent={progress.outplayed}
      progressGoal={currentGoal}
      progressPercent={selectedProgress}
      progressTooltip={progressTooltip}
      recentContent={
        recentSets.length === 0 ? (
          <p className="text-sm text-white/55">No saved Crazyhouse sets yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {recentSets.map((set) => (
              <div key={set.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                <button type="button" onClick={() => {
                  setBucket(set.metadata.sampledBucket);
                  setProgress(readVariantRatingSparringProgress("crazyhouse", set.metadata.sampledBucket));
                  setActiveSet(set);
                }} className="block w-full text-left font-semibold text-white hover:text-emerald-300">
                  {set.title}
                </button>
                <div className="mt-1 text-xs text-white/45">{set.moments.length} positions</div>
                <button type="button" onClick={async () => { await deleteVariantRatingSparringSet(set.id); await loadRecentSets(); }} className="mt-2 text-xs text-red-200/80 hover:text-red-100">
                  Delete
                </button>
              </div>
            ))}
          </div>
        )
      }
      recentOpen={recentOpen}
      sourceLabel="Crazyhouse"
      startPending={status === "loading"}
      trainAs={trainAs}
    />
  );
}
