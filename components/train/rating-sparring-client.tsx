"use client";
import { useTrainingOwner } from "./training-account";
import { sparringLogin, useSparringReturn } from "@/lib/sparring-return";
import { useRouter } from "next/navigation";

import { useCallback, useEffect, useRef, useState } from "react";

import { QuickPlayClient } from "@/components/quick-play/quick-play-client";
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
import { requestStandardRatingSparring } from "@/lib/api/lichess-client";

class EngineUnavailable extends Error {}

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
const RATING_SPARRING_SELECTED_BUCKET_KEY =
  "yourline.ratingSparring.selectedBucket.v1";
const MAX_PLAYER_PREPARATION_ATTEMPTS = 8;

function createTrainingSetId(): string {
  return `rating-sparring-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isRatingSparringGameMetadata(
  value: unknown,
): value is RatingSparringGameMetadata {
  if (typeof value !== "object" || value === null) return false;
  const metadata = value as Record<string, unknown>;
  return (
    typeof metadata.sampledUsername === "string" &&
    typeof metadata.sampledBucket === "number" &&
    typeof metadata.sampledRating === "number" &&
    (metadata.trainSide === "white" || metadata.trainSide === "black") &&
    (metadata.speed === "rapid" ||
      metadata.speed === "blitz" ||
      metadata.speed === "classical") &&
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

function readStoredBucket(): number {
  try {
    const stored = Number(
      window.localStorage.getItem(RATING_SPARRING_SELECTED_BUCKET_KEY),
    );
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
  return SPEEDS.filter(
    (item) => item === speed || selectedSpeeds.includes(item),
  );
}

export function RatingSparringClient() {
  const owner = useTrainingOwner();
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
  const [status, setStatus] = useState<GenerationStatus>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [activeSet, setActiveSet] = useState<PgnTrainingStoredSet | null>(null);
  const [recentSets, setRecentSets] = useState<PgnTrainingStoredSet[]>([]);
  const [recentOpen, setRecentOpen] = useState(false);
  const [progress, setProgress] = useState<RatingSparringProgressEntry>(() =>
    createEmptyRatingSparringProgress(1500),
  );

  const generating = status === "finding" || status === "generating";
  const currentGoal = resolveRatingSparringGoal(progress.outplayed);

  const clearLoadedGame = useCallback(() => {
    generationTokenRef.current += 1;
    generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    setMessage(null);
    setStatus("idle");
  }, []);

  const loadRecentSets = useCallback(async () => {
    try {
      setRecentSets(await listRecentPgnTrainingSets(12, "sparring", owner));
    } catch {
      setRecentSets([]);
    }
  }, [owner]);

  useEffect(() => {
    let active = true;
    const storedBucket = readStoredBucket();
    bucketRef.current = storedBucket;
    setBucket(storedBucket);
    setProgress(readRatingSparringProgress(storedBucket, owner));
    const sync = () => void syncRatingSparringProgressWithCloud(owner).then(() => {
      if (!active) return;
      setProgress(readRatingSparringProgress(bucketRef.current, owner));
    });
    sync();
    window.addEventListener("online", sync);
    return () => {
      window.removeEventListener("online", sync);
      generationTokenRef.current++;
      generationAbortRef.current.abort();
      active = false;
    };
  }, [owner]);

  useEffect(() => {
    bucketRef.current = bucket;
    setProgress(readRatingSparringProgress(bucket, owner));
    try {
      window.localStorage.setItem(
        RATING_SPARRING_SELECTED_BUCKET_KEY,
        String(bucket),
      );
    } catch {
      // Best-effort preference.
    }
  }, [bucket, owner]);

  const router = useRouter();
  useSparringReturn<PgnTrainingStoredSet>(
    "standard",
    owner,
    set => savePgnTrainingSet(set, owner),
    () => setStatus("generating"),
    set => {
      if (set) {
        setActiveSet(set);
        setTrainAs(set.side);
        void loadRecentSets();
      }
      setStatus(set ? "ready" : "idle");
    },
    message => {
      setStatus("error");
      setMessage(message);
    },
  );

  useEffect(() => {
    void loadRecentSets();
  }, [loadRecentSets]);

  useEffect(() => {
    if (!activeSet) setProgress(readRatingSparringProgress(bucket, owner));
  }, [activeSet, bucket, owner]);

  const prepareGame = useCallback(
    async ({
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
          const result = await analyze(candidate.fen, {
            ...RATING_SPARRING_STANDARD_ANALYSIS_OPTIONS,
            signal,
          }).catch(() => null);
          if (!result || result.completionReason === "error" || result.completionReason === "no_worker" ||
              (result.scoreCp === null && result.mateIn === null)) {
            throw new EngineUnavailable("Stockfish couldn’t check the game. Reload the page and try again.");
          }
          return result;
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
    },
    [analyze],
  );

  const fetchGame = useCallback(async () => {
    const token = generationTokenRef.current + 1;
    generationTokenRef.current = token;
    generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    const generationSignal = generationAbortRef.current.signal;
    setStatus("finding");
    setMessage(null);
    try {
      const excludedPlayers = new Set<string>();
      for (
        let playerAttempt = 0;
        playerAttempt < MAX_PLAYER_PREPARATION_ATTEMPTS;
        playerAttempt += 1
      ) {
        const params = new URLSearchParams({
          bucket: String(bucket),
          speeds: selectedSpeeds.join(","),
          trainAs,
        });
        if (excludedPlayers.size > 0) {
          params.set("exclude", [...excludedPlayers].join(","));
        }
        const { payload, response } =
          await requestStandardRatingSparring(params, generationSignal);
        if (generationSignal.aborted) return;
        if (!response.ok || !payload) break;
        if (
          typeof payload.sampledUsername !== "string" ||
          !payload.sampledUsername.trim()
        )
          break;
        excludedPlayers.add(payload.sampledUsername.toLowerCase());
        if (!Array.isArray(payload.candidates)) continue;

        for (const candidate of payload.candidates) {
          if (!candidate || typeof candidate !== "object") continue;
          const row = candidate as Record<string, unknown>;
          if (typeof row.pgn !== "string" || !row.pgn.trim()) continue;
          if (
            !isRatingSparringGameMetadata(row.metadata) ||
            row.metadata.trainSide !== trainAs
          )
            continue;

          let set: PgnTrainingStoredSet;
          try {
            set = await prepareGame({
              metadata: row.metadata,
              sourcePgn: row.pgn,
              side: trainAs,
              signal: generationSignal,
              token,
            });
          } catch (error) {
            if (generationSignal.aborted) return;
            if (error instanceof EngineUnavailable) throw error;
            continue;
          }
          if (generationSignal.aborted) return;
          setStatus("generating");
          const user = await readBrowserSessionUser();
          if (generationSignal.aborted) return;
          if (!user) {
            router.push(sparringLogin("standard", set));
            return;
          }
          if (user.id !== owner) return;
          await savePgnTrainingSet(set, owner);
          if (generationSignal.aborted) return;
          setActiveSet(set);
          setStatus("ready");
          void loadRecentSets();
          return;
        }
      }
      throw new Error(
        "Could not find a game with 4 playable positions within the -1.2 to +1.2 evaluation range after checking several players. Try again.",
      );
    } catch (error) {
      if (generationTokenRef.current !== token) return;
      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not load a sparring game.",
      );
    }
  }, [bucket, loadRecentSets, owner, prepareGame, router, selectedSpeeds, trainAs]);

  if (activeSet) {
    return (
      <div className="matchSession">
        <QuickPlayClient
          positions={activeSet.positions}
          onReturn={() => {
            setActiveSet(null);
            clearLoadedGame();
          }}
          sessionSource={{
            mode: "custom_pgn",
            setId: activeSet.id,
            setTitle: activeSet.title,
            ratingSparring: activeSet.ratingSparring ?? null,
          }}
        />
      </div>
    );
  }

  const progressTooltip = `Lifetime points: ${progress.outplayed} in ${progress.attempts} attempts. Next milestone: ${currentGoal}. Earn a point when your first different move scores at least 2 accuracy points above the original move on the same board. Matches and unavailable comparisons earn no points.`;

  return (
    <RatingSparringSetupView
      activeVariant="standard"
      bucket={bucket}
      busy={generating}
      message={message}
      trainAs={trainAs}
      onBucketChange={setBucket}
      onTrainAsChange={setTrainAs}
      onStart={() => void fetchGame()}
      onCancel={clearLoadedGame}
      startPending={status === "generating"}
      progressTooltip={progressTooltip}
      progressCurrent={progress.outplayed}
      progressGoal={currentGoal}
      speeds={selectedSpeeds}
      onSpeed={(speed) =>
        setSelectedSpeeds((current) => toggleSelectedSpeed(current, speed))
      }
      recentOpen={recentOpen}
      onToggleRecent={() => setRecentOpen((o) => !o)}
      recentContent={
        recentSets.length === 0 ? (
          <p className="text-sm text-white/55">No rating sparring sets yet.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {recentSets.map((set) => (
              <div
                key={set.id}
                className="rounded-lg border border-white/10 bg-black/20 p-3"
              >
                <button
                  type="button"
                  onClick={() => setActiveSet(set)}
                  className="block w-full text-left font-semibold text-white hover:text-amber-200"
                >
                  {set.title}
                </button>
                <div className="mt-1 text-xs text-white/45">
                  {new Date(set.updatedAt).toLocaleDateString()} /{" "}
                  {set.positions.length} positions
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deletePgnTrainingSet(set.id, owner);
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
