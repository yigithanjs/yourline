"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DASHBOARD_TRAINING_DATA_REFRESH_EVENT } from "@/lib/dashboard-data-events";
import {
  pullProgressionCloudToLocal,
  requestProgressionCloudSync,
  type CloudProgressCounters,
} from "@/lib/progression-cloud-sync";
import {
  readBrowserSessionUser,
  subscribeToAuthState,
} from "@/lib/auth/browser-client";
import { readActiveProgressionUser } from "@/lib/progression-cloud-sync-metadata";
import { readTrainingFocus } from "@/lib/training-focus-storage";
import {
  getActiveDueWeakPositionsCount,
  getActiveWeakPositionsCount,
  getFixedDueWeakPositionsCount,
  getFixedWeakPositionsCount,
} from "@/lib/training-spaced-repetition";
import {
  readDailyQuestHistory,
  type DailyQuestHistory,
} from "@/lib/daily-quest-history-storage";
import {
  readTrainingSessionTotal,
  readTrainingSessions,
  type TrainingSessionEntry,
} from "@/lib/training-session-storage";
import type { FocusRecommendation } from "@/lib/training-focus";

type DashboardTrainingDataSnapshot = {
  sessions: TrainingSessionEntry[];
  localSessionTotal: number;
  dailyQuestHistory: DailyQuestHistory;
  cloudProgressCounters: CloudProgressCounters | null;
  focus: FocusRecommendation | null;
  srsCounts: {
    activeDue: number;
    activeTotal: number;
    fixedDue: number;
    fixedTotal: number;
    // Legacy aliases kept temporarily for compatibility.
    due: number;
    queued: number;
  };
  isAuthenticated: boolean;
  authResolved: boolean;
  refreshedAt: number;
};

type DashboardTrainingDataValue = DashboardTrainingDataSnapshot & {
  refresh: () => void;
  reviewsOffline: boolean;
  retryReviews: () => void;
};

const DashboardTrainingDataContext = createContext<DashboardTrainingDataValue | null>(null);
const CLOUD_PULL_INTERVAL_ACTIVE_MS = 180_000;
const CLOUD_PULL_INTERVAL_IDLE_MS = 300_000;
const CLOUD_PULL_IDLE_THRESHOLD = 2;
const CLOUD_PULL_JITTER_MAX_MS = 15_000;
const CLOUD_PULL_BURST_GUARD_MS = 20_000;

function readSnapshot(): DashboardTrainingDataSnapshot {
  return {
    sessions: readTrainingSessions(),
    localSessionTotal: readTrainingSessionTotal(),
    dailyQuestHistory: readDailyQuestHistory(),
    cloudProgressCounters: null,
    focus: readTrainingFocus(),
    srsCounts: {
      activeDue: getActiveDueWeakPositionsCount(),
      activeTotal: getActiveWeakPositionsCount(),
      fixedDue: getFixedDueWeakPositionsCount(),
      fixedTotal: getFixedWeakPositionsCount(),
      due: getActiveDueWeakPositionsCount(),
      queued: getActiveWeakPositionsCount(),
    },
    isAuthenticated: true,
    authResolved: true,
    refreshedAt: Date.now(),
  };
}

function readGuestSnapshot(): DashboardTrainingDataSnapshot {
  return {
    sessions: [],
    localSessionTotal: 0,
    dailyQuestHistory: { days: {} },
    cloudProgressCounters: null,
    focus: null,
    srsCounts: {
      activeDue: 0,
      activeTotal: 0,
      fixedDue: 0,
      fixedTotal: 0,
      due: 0,
      queued: 0,
    },
    isAuthenticated: false,
    authResolved: true,
    refreshedAt: Date.now(),
  };
}

const INITIAL_SNAPSHOT: DashboardTrainingDataSnapshot = {
  sessions: [],
  localSessionTotal: 0,
  dailyQuestHistory: { days: {} },
  cloudProgressCounters: null,
  focus: null,
  srsCounts: {
    activeDue: 0,
    activeTotal: 0,
    fixedDue: 0,
    fixedTotal: 0,
    due: 0,
    queued: 0,
  },
  isAuthenticated: false,
  authResolved: false,
  refreshedAt: 0,
};

export function TrainingDataProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<DashboardTrainingDataSnapshot>(INITIAL_SNAPSHOT);
  const [owner, setOwner] = useState<string | null>(null);
  const isAuthenticated = Boolean(owner);
  const [reviewsOffline, setReviewsOffline] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const currentOwner = useRef<string | null>(null);
  const cloudPullInFlightRef = useRef<Promise<boolean> | null>(null);
  const noChangePullsRef = useRef(0);

  const refresh = useCallback(() => {
    if (!authResolved) return;
    if (!isAuthenticated) {
      setSnapshot(readGuestSnapshot());
      return;
    }
    if (readActiveProgressionUser() !== owner) return;
    setSnapshot((previous) => ({
      ...readSnapshot(),
      cloudProgressCounters: previous.cloudProgressCounters,
    }));
  }, [authResolved, isAuthenticated, owner]);

  const hydrateFromCloud = useCallback(async () => {
    if (!authResolved) return false;
    if (!isAuthenticated) {
      setSnapshot(readGuestSnapshot());
      return false;
    }

    if (cloudPullInFlightRef.current) {
      return await cloudPullInFlightRef.current;
    }

    const task = (async (): Promise<boolean> => {
      const pulled = await pullProgressionCloudToLocal().catch(() => null);
      if (currentOwner.current !== owner) return false;
      const scoped = readActiveProgressionUser() === owner;
      setReviewsOffline(!pulled?.reviewsAvailable || !scoped);
      if (!scoped) {
        setSnapshot(readGuestSnapshot());
        return false;
      }
      const nextSnapshot = readSnapshot();
      setSnapshot((previous) => ({
        ...nextSnapshot,
        cloudProgressCounters: pulled?.progressCounters ?? previous.cloudProgressCounters,
      }));
      return pulled?.appliedAnyCloudState ?? false;
    })().finally(() => {
      if (cloudPullInFlightRef.current === task) cloudPullInFlightRef.current = null;
    });

    cloudPullInFlightRef.current = task;
    return await task;
  }, [authResolved, isAuthenticated, owner]);

  useEffect(() => {
    let mounted = true;
    let receivedEvent = false;
    function applyUser(id: string | null) {
      if (!mounted) return;
      if (currentOwner.current !== id) {
        currentOwner.current = id;
        cloudPullInFlightRef.current = null;
        setSnapshot(INITIAL_SNAPSHOT);
        setReviewsOffline(false);
      }
      setOwner(id);
      setAuthResolved(true);
    }
    void readBrowserSessionUser().then((user) => {
      if (!receivedEvent) applyUser(user?.id ?? null);
    });
    const subscription = subscribeToAuthState((_event, session) => {
      receivedEvent = true;
      applyUser(session?.user.id ?? null);
    });

    return () => {
      mounted = false;
      currentOwner.current = null;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authResolved) return;
    refresh();
    const sync = () => refresh();
    window.addEventListener("storage", sync);
    window.addEventListener(DASHBOARD_TRAINING_DATA_REFRESH_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(DASHBOARD_TRAINING_DATA_REFRESH_EVENT, sync);
    };
  }, [authResolved, refresh]);

  useEffect(() => {
    if (!authResolved) return;
    if (!isAuthenticated) {
      setSnapshot(readGuestSnapshot());
      return;
    }

    void hydrateFromCloud().then(() => {
      if (currentOwner.current === owner) requestProgressionCloudSync(450);
    });
  }, [authResolved, hydrateFromCloud, isAuthenticated, owner]);

  useEffect(() => {
    if (!authResolved || !isAuthenticated) return;
    let lastHydrateAt = 0;
    let timeoutId: number | null = null;
    let active = true;
    noChangePullsRef.current = 0;

    const clearScheduledPull = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const scheduleNextPull = () => {
      if (!active) return;
      clearScheduledPull();
      const baseIntervalMs =
        noChangePullsRef.current >= CLOUD_PULL_IDLE_THRESHOLD
          ? CLOUD_PULL_INTERVAL_IDLE_MS
          : CLOUD_PULL_INTERVAL_ACTIVE_MS;
      const jitterMs = Math.floor(Math.random() * CLOUD_PULL_JITTER_MAX_MS);
      timeoutId = window.setTimeout(() => {
        void runHydrate("poll");
      }, baseIntervalMs + jitterMs);
    };

    const runHydrate = async (reason: "poll" | "focus" | "visibility") => {
      const now = Date.now();
      if (now - lastHydrateAt < CLOUD_PULL_BURST_GUARD_MS) {
        if (reason === "poll") {
          scheduleNextPull();
        }
        return;
      }
      lastHydrateAt = now;
      if (reason !== "poll") {
        noChangePullsRef.current = 0;
      }
      const changed = await hydrateFromCloud();
      if (!active) return;
      noChangePullsRef.current = changed ? 0 : noChangePullsRef.current + 1;
      if (reason === "poll") {
        scheduleNextPull();
      }
    };

    const onWindowFocus = () => {
      noChangePullsRef.current = 0;
      clearScheduledPull();
      void runHydrate("focus").finally(() => {
        scheduleNextPull();
      });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      noChangePullsRef.current = 0;
      clearScheduledPull();
      void runHydrate("visibility").finally(() => {
        scheduleNextPull();
      });
    };

    scheduleNextPull();

    const onOnline = () => {
      lastHydrateAt = 0;
      onWindowFocus();
      requestProgressionCloudSync(450);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("focus", onWindowFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("focus", onWindowFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearScheduledPull();
    };
  }, [authResolved, hydrateFromCloud, isAuthenticated]);

  const value = useMemo<DashboardTrainingDataValue>(
    () => ({
      ...snapshot,
      refresh,
      reviewsOffline,
      retryReviews: () => { void hydrateFromCloud(); },
    }),
    [snapshot, refresh, reviewsOffline, hydrateFromCloud],
  );

  return (
    <DashboardTrainingDataContext.Provider value={value}>
      {children}
    </DashboardTrainingDataContext.Provider>
  );
}

export function useDashboardTrainingData(): DashboardTrainingDataValue {
  const context = useContext(DashboardTrainingDataContext);
  if (!context) {
    throw new Error("useDashboardTrainingData must be used inside TrainingDataProvider");
  }
  return context;
}
