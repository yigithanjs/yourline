"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
import { useModeBriefDisclosure } from "@/components/mode-brief";
import { RatingSparringSetupView } from "@/components/train/rating-sparring-setup-view";
import {
  buildPgnTrainingTitle,
  type PgnTrainingSide,
} from "@/lib/pgn-training";
import {
  buildStandardRatingSparringPositions,
  RATING_SPARRING_STANDARD_ANALYSIS_OPTIONS,
} from "@/lib/rating-sparring-set";
import {
  deletePgnTrainingSet,
  listRecentPgnTrainingSets,
  savePgnTrainingSet,
  type PgnTrainingStoredSet,
} from "@/lib/pgn-training-storage";
import {
  RATING_SPARRING_BUCKETS,
  createEmptyRatingSparringProgress,
  readRatingSparringProgress,
  resolveRatingSparringGoal,
  type RatingSparringProgressEntry,
} from "@/lib/rating-sparring-progress";
import { syncRatingSparringProgressWithCloud } from "@/lib/rating-sparring-cloud-progress";
import { useQuickPlayStockfish } from "@/lib/quick-play-stockfish";
import { readBrowserSessionUser } from "@/lib/auth/browser-client";
import { resolvePreferredRatingSparringSide } from "@/lib/rating-sparring-train-side";
import { requestStandardRatingSparring } from "@/lib/api/lichess-client";

type RatingSparringSpeed = "rapid" | "blitz" | "classical";

type RatingSparringGameMetadata = {
  sampledUsername: string;
  sampledBucket: number;
  sampledRating: number;
  trainSide: PgnTrainingSide;
  speed: RatingSparringSpeed;
  gameUrl: string | null;
  date: string | null;
  event: string | null;
  result: string | null;
  white: string;
  black: string;
  whiteRating: number;
  blackRating: number;
};

type GenerationStatus = "idle" | "finding" | "ready" | "generating" | "error";

const SPEEDS: RatingSparringSpeed[] = ["rapid", "blitz", "classical"];
const RATING_SPARRING_SELECTED_BUCKET_KEY = "yourline.ratingSparring.selectedBucket.v1";
const MAX_PLAYER_PREPARATION_ATTEMPTS = 8;

function createTrainingSetId(): string {
  return `rating-sparring-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isRatingSparringGameMetadata(value: unknown): value is RatingSparringGameMetadata {
  if (typeof value !== "object" || value === null) return false;
  const metadata = value as Record<string, unknown>;
  return (
    typeof metadata.sampledUsername === "string" &&
    typeof metadata.sampledBucket === "number" &&
    typeof metadata.sampledRating === "number" &&
    (metadata.trainSide === "white" || metadata.trainSide === "black") &&
    (metadata.speed === "rapid" || metadata.speed === "blitz" || metadata.speed === "classical") &&
    (typeof metadata.gameUrl === "string" || metadata.gameUrl === null) &&
    (typeof metadata.date === "string" || metadata.date === null) &&
    (typeof metadata.event === "string" || metadata.event === null) &&
    (typeof metadata.result === "string" || metadata.result === null) &&
    typeof metadata.white === "string" &&
    typeof metadata.black === "string" &&
    typeof metadata.whiteRating === "number" &&
    typeof metadata.blackRating === "number"
  );
}

function progressFor(entry: RatingSparringProgressEntry) {
  return Math.min(100, Math.round((entry.outplayed / resolveRatingSparringGoal(entry.outplayed)) * 100));
}

function readStoredBucket(): number {
  try {
    const stored = Number(window.localStorage.getItem(RATING_SPARRING_SELECTED_BUCKET_KEY));
    return RATING_SPARRING_BUCKETS.includes(stored) ? stored : 1500;
  } catch {
    return 1500;
  }
}

function toggleSelectedSpeed(
  selectedSpeeds: RatingSparringSpeed[],
  speed: RatingSparringSpeed,
): RatingSparringSpeed[] {
  if (selectedSpeeds.includes(speed)) {
    return selectedSpeeds.length > 1
      ? selectedSpeeds.filter((item) => item !== speed)
      : selectedSpeeds;
  }
  return SPEEDS.filter((item) => item === speed || selectedSpeeds.includes(item));
}

export function RatingSparringClient() {
  const ratingBrief = useModeBriefDisclosure("Rating Sparring");
  const { analyze } = useQuickPlayStockfish();
  const generationTokenRef = useRef(0);
  const generationAbortRef = useRef<AbortController>(new AbortController());
  const bucketRef = useRef(1500);
  const [bucket, setBucket] = useState(1500);
  const [selectedSpeeds, setSelectedSpeeds] = useState<RatingSparringSpeed[]>([
    "rapid",
    "blitz",
    "classical",
  ]);
  const [trainAs, setTrainAs] = useState<PgnTrainingSide>("white");
  const [pgn, setPgn] = useState("");
  const [game, setGame] = useState<RatingSparringGameMetadata | null>(null);
  const [status, setStatus] = useState<GenerationStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [preparedSet, setPreparedSet] = useState<PgnTrainingStoredSet | null>(null);
  const [activeSet, setActiveSet] = useState<PgnTrainingStoredSet | null>(null);
  const [recentSets, setRecentSets] = useState<PgnTrainingStoredSet[]>([]);
  const [recentOpen, setRecentOpen] = useState(false);
  const [progress, setProgress] = useState<RatingSparringProgressEntry>(() =>
    createEmptyRatingSparringProgress(1500),
  );

  const generating = status === "finding" || status === "generating";
  const currentGoal = resolveRatingSparringGoal(progress.outplayed);
  const selectedProgress = useMemo(() => progressFor(progress), [progress]);

  const clearLoadedGame = useCallback(() => {
    generationTokenRef.current += 1;
    generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    setPgn("");
    setGame(null);
    setPreparedSet(null);
    setMessage(null);
    setStatus("idle");
  }, []);

  const loadRecentSets = useCallback(async () => {
    try {
      const sets = await listRecentPgnTrainingSets(20);
      setRecentSets(sets.filter((set) => Boolean(set.ratingSparring)).slice(0, 12));
    } catch {
      setRecentSets([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const storedBucket = readStoredBucket();
    bucketRef.current = storedBucket;
    setBucket(storedBucket);
    setProgress(readRatingSparringProgress(storedBucket));
    void syncRatingSparringProgressWithCloud().then(() => {
      if (!active) return;
      setProgress(readRatingSparringProgress(bucketRef.current));
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bucketRef.current = bucket;
    setProgress(readRatingSparringProgress(bucket));
    try {
      window.localStorage.setItem(RATING_SPARRING_SELECTED_BUCKET_KEY, String(bucket));
    } catch {
      // Best-effort preference.
    }
  }, [bucket]);

  useEffect(() => {
    void loadRecentSets();
  }, [loadRecentSets]);

  useEffect(() => {
    if (!activeSet) setProgress(readRatingSparringProgress(bucket));
  }, [activeSet, bucket]);

  const prepareGame = useCallback(async ({
    metadata,
    sourcePgn,
    side,
    signal,
    token,
  }: {
    metadata: RatingSparringGameMetadata;
    sourcePgn: string;
    side: PgnTrainingSide;
    signal: AbortSignal;
    token: number;
  }): Promise<PgnTrainingStoredSet> => {
    const generated = await buildStandardRatingSparringPositions({
      pgn: sourcePgn,
      trainSide: side,
      analyzeCandidate: async (candidate) => {
        if (generationTokenRef.current !== token) {
          throw new Error("Rating Sparring generation was replaced.");
        }
        return analyze(candidate.fen, {
          ...RATING_SPARRING_STANDARD_ANALYSIS_OPTIONS,
          signal,
        });
      },
    });
    const now = Date.now();
    return {
      id: createTrainingSetId(),
      title: buildPgnTrainingTitle(generated.headers, "Rating Sparring"),
      createdAt: now,
      updatedAt: now,
      source: "pgn",
      side,
      positions: generated.positions,
      ratingSparring: {
        sampledRating: metadata.sampledRating,
        trainSide: side,
        whiteRating: metadata.whiteRating,
        blackRating: metadata.blackRating,
      },
    };
  }, [analyze]);

  const fetchGame = useCallback(async () => {
    const token = generationTokenRef.current + 1;
    generationTokenRef.current = token;
    generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    const generationSignal = generationAbortRef.current.signal;
    setStatus("finding");
    setMessage(null);
    setGame(null);
    setPgn("");
    setPreparedSet(null);
    try {
      const excludedPlayers = new Set<string>();
      for (let playerAttempt = 0; playerAttempt < MAX_PLAYER_PREPARATION_ATTEMPTS; playerAttempt += 1) {
        const params = new URLSearchParams({
          bucket: String(bucket),
          speeds: selectedSpeeds.join(","),
          trainAs: "either",
        });
        if (excludedPlayers.size > 0) {
          params.set("exclude", [...excludedPlayers].join(","));
        }
        const { payload, response } = await requestStandardRatingSparring(params);
        if (!response.ok || !payload) break;
        if (typeof payload.sampledUsername !== "string" || !payload.sampledUsername.trim()) break;
        excludedPlayers.add(payload.sampledUsername.toLowerCase());
        if (!Array.isArray(payload.candidates)) continue;

        for (const candidate of payload.candidates) {
          if (!candidate || typeof candidate !== "object") continue;
          const row = candidate as Record<string, unknown>;
          if (typeof row.pgn !== "string" || !row.pgn.trim()) continue;
          if (!isRatingSparringGameMetadata(row.metadata)) continue;

          try {
            const preferredSide = resolvePreferredRatingSparringSide(
              row.metadata.result,
              row.metadata.trainSide,
            );
            const set = await prepareGame({
              metadata: row.metadata,
              sourcePgn: row.pgn,
              side: preferredSide,
              signal: generationSignal,
              token,
            });
            if (generationTokenRef.current !== token) return;
            const metadata = { ...row.metadata, trainSide: preferredSide };
            setPgn(row.pgn);
            setGame(metadata);
            setPreparedSet(set);
            setTrainAs(preferredSide);
            setStatus("ready");
            return;
          } catch (error) {
            if (generationTokenRef.current !== token) return;
            if (error instanceof DOMException && error.name === "AbortError") return;
          }
        }
      }
      throw new Error(
        "Could not find a game with 4 playable positions within the -1.2 to +1.2 evaluation range after checking several players. Try again.",
      );
    } catch (error) {
      if (generationTokenRef.current !== token) return;
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not load a sparring game.");
    }
  }, [bucket, prepareGame, selectedSpeeds]);

  const changeTrainAs = useCallback(async (side: PgnTrainingSide) => {
    setTrainAs(side);
    if (!game || !pgn) return;

    const token = generationTokenRef.current + 1;
    generationTokenRef.current = token;
    generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    setStatus("finding");
    setMessage(null);
    setGame(null);
    setPreparedSet(null);
    try {
      const set = await prepareGame({
        metadata: game,
        sourcePgn: pgn,
        side,
        signal: generationAbortRef.current.signal,
        token,
      });
      if (generationTokenRef.current !== token) return;
      setGame({ ...game, trainSide: side });
      setPreparedSet(set);
      setStatus("ready");
    } catch {
      if (generationTokenRef.current !== token) return;
      setPgn("");
      setStatus("error");
      setMessage(
        `This game does not contain 4 playable ${side} positions within the -1.2 to +1.2 evaluation range. Get another game.`,
      );
    }
  }, [game, pgn, prepareGame]);

  const generateSet = useCallback(async () => {
    const user = await readBrowserSessionUser();
    if (!user) {
      window.location.href = `/auth/login?next=${encodeURIComponent("/train/rating-sparring")}`;
      return;
    }

    if (!pgn.trim() || !game || !preparedSet) {
      setMessage("Get a game first, then start sparring.");
      return;
    }

    setStatus("generating");
    setMessage(null);

    try {
      await savePgnTrainingSet(preparedSet);
      setActiveSet(preparedSet);
      setStatus("ready");
      void loadRecentSets();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not create the sparring set.");
    }
  }, [game, loadRecentSets, pgn, preparedSet]);

  if (activeSet) {
    return (
      <QuickPlayClient
        positions={activeSet.positions}
        sessionSource={{
          mode: "custom_pgn",
          setId: activeSet.id,
          setTitle: activeSet.title,
          ratingSparring: activeSet.ratingSparring ?? null,
        }}
      />
    );
  }

  const progressTooltip = `Lifetime points: ${progress.outplayed} in ${progress.attempts} attempts. Next milestone: ${currentGoal}. Earn a point when your first different move scores at least 2 accuracy points above the original move on the same board. Matches and unavailable comparisons earn no points.`;

  return (
    <RatingSparringSetupView
      activeVariant="standard"
      briefDismissed={ratingBrief.dismissed}
      briefText="Pick a rating band, play through real games, and see whether your decisions can match or outplay players at that level."
      briefTitle="Rating Sparring"
      bucket={bucket}
      busy={generating}
      game={game}
      getGamePending={status === "finding"}
      message={message}
      onBucketChange={(nextBucket) => {
        setBucket(nextBucket);
        clearLoadedGame();
      }}
      onDismissBrief={ratingBrief.dismiss}
      onGetGame={() => void fetchGame()}
      onRestoreBrief={ratingBrief.restore}
      onStart={() => void generateSet()}
      onToggleRecent={() => setRecentOpen((current) => !current)}
      onTrainAsChange={(side) => void changeTrainAs(side)}
      progressCurrent={progress.outplayed}
      progressAttempts={progress.attempts}
      progressGoal={currentGoal}
      progressPercent={selectedProgress}
      progressTooltip={progressTooltip}
      recentOpen={recentOpen}
      sourceLabel="Lichess"
      startPending={status === "generating"}
      trainAs={trainAs}
      extraControls={
        <div className="border-t border-white/10 pt-7">
          <div className="mb-4 text-lg uppercase tracking-wide text-white/55">Time control</div>
          <div className="grid grid-cols-3 gap-3">
            {SPEEDS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setSelectedSpeeds((current) => toggleSelectedSpeed(current, item));
                  clearLoadedGame();
                }}
                disabled={generating}
                className={`h-12 rounded-lg border text-sm font-semibold capitalize ${
                  selectedSpeeds.includes(item)
                    ? "border-emerald-300/25 bg-emerald-500 text-white"
                    : "border-white/10 bg-white/[0.04] text-white/60 hover:text-white"
                }`}
                aria-pressed={selectedSpeeds.includes(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      }
      recentContent={
        recentSets.length === 0 ? (
          <p className="text-sm text-white/55">No rating sparring sets yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {recentSets.map((set) => (
              <div key={set.id} className="rounded-lg border border-white/10 bg-black/20 p-3">
                <button
                  type="button"
                  onClick={() => setActiveSet(set)}
                  className="block w-full text-left font-semibold text-white hover:text-emerald-300"
                >
                  {set.title}
                </button>
                <div className="mt-1 text-xs text-white/45">
                  {new Date(set.updatedAt).toLocaleDateString()} / {set.positions.length} positions
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deletePgnTrainingSet(set.id);
                    await loadRecentSets();
                  }}
                  className="mt-2 text-xs text-red-200/80 hover:text-red-100"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )
      }
    />
  );
}
