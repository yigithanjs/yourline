"use client";

import "@/components/chessboard/chessground-runtime";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Database,
  Gauge,
  Link2,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import {
  BOARD_THEME_KEY,
  BOARD_THEMES,
  BOARD_THEME_CLASSES,
  BOARD_THEME_SWATCHES,
  defaultBoardTheme,
  getBoardThemeBackground,
  type BoardTheme,
} from "@/lib/board-theme";
import {
  defaultQuickPlaySettings,
  readQuickPlaySettings,
  type QuickPlaySettings,
  writeQuickPlaySettings,
} from "@/lib/quick-play-settings";
import {
  analysisEnginePresets,
  defaultAnalysisEngineSettings,
  readAnalysisEngineSettings,
  resolveAnalysisEngineSettings,
  type AnalysisEngineProfileId,
  type AnalysisEngineSettings,
  writeAnalysisEngineSettings,
} from "@/lib/analysis-engine-settings";
import { resolveIsMobileAnalysisProfile } from "@/lib/analysis-device-profile";
import { resetBoardResizePreference } from "@/lib/board-resize";
import { StorageBackupCard } from "@/components/dashboard/storage-backup-card";
import { Maia2InstallCard } from "@/components/maia2-install-card";
import { LichessAccountCard } from "@/components/settings/lichess-account-card";
import { AccountDataControls } from "@/components/settings/account-data-controls";

type SettingsTab = "engine" | "board" | "training" | "accounts" | "data";
type OpponentThinkingPresetId = "instant" | "quick" | "steady" | "deep";
type NumberDraftKey =
  | "opponentDepth"
  | "opponentTimeMs"
  | "analysisDepth"
  | "analysisTimeMs"
  | "computerReviewDepth"
  | "computerReviewTimeoutMs";

type OpponentThinkingPreset = {
  id: OpponentThinkingPresetId;
  label: string;
  depth: number;
  timeMs: number;
};

const TABS: Array<{ id: SettingsTab; label: string; icon: ReactNode }> = [
  { id: "engine", label: "Engine", icon: <Gauge size={16} /> },
  { id: "board", label: "Board", icon: <Palette size={16} /> },
  { id: "training", label: "Training", icon: <SlidersHorizontal size={16} /> },
  { id: "accounts", label: "Accounts", icon: <Link2 size={16} /> },
  { id: "data", label: "Data", icon: <Database size={16} /> },
];

const OPPONENT_THINKING_PRESETS: OpponentThinkingPreset[] = [
  { id: "instant", label: "Instant", depth: 8, timeMs: 180 },
  { id: "quick", label: "Quick", depth: 10, timeMs: 300 },
  { id: "steady", label: "Steady", depth: 12, timeMs: 500 },
  { id: "deep", label: "Deep", depth: 14, timeMs: 800 },
];

const BOARD_THEME_LABELS: Record<BoardTheme, string> = {
  classic: "Maple",
  tournament_green: "Tournament",
  blue_gray: "Blue Gray",
  slate: "Slate",
  wood: "Wood",
  golden_wood: "Golden Wood",
  walnut: "Walnut",
  rosewood: "Rosewood",
  graphite: "Graphite",
};

const PIECE_SETS = [
  {
    id: "cburnett",
    label: "Cburnett",
    note: "Current",
  },
] as const;

const previewPieceStyle = {
  display: "block",
  height: "100%",
  left: "0",
  position: "absolute",
  top: "0",
  transform: "none",
  width: "100%",
} as const;

const previewPieceBoxStyle = {
  display: "block",
  flex: "0 0 44px",
  height: "44px",
  position: "relative",
  width: "44px",
} as const;

function PiecePreview({
  label,
  piece,
}: {
  label: string;
  piece: "king" | "knight";
}) {
  const boxRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;

    const pieceElement = document.createElement("piece");
    pieceElement.className = `${piece} white`;
    pieceElement.setAttribute("aria-label", label);
    Object.assign(pieceElement.style, previewPieceStyle);
    box.replaceChildren(pieceElement);

    return () => {
      box.replaceChildren();
    };
  }, [label, piece]);

  return <span ref={boxRef} className="cg-wrap" style={previewPieceBoxStyle} />;
}

const ENGINE_PROFILE_LABELS: Record<AnalysisEngineProfileId, string> = {
  auto: "Auto",
  fast: "Fast",
  balanced: "Balanced",
  deep: "Deep",
  custom: "Custom",
};

const ENGINE_PROFILE_NOTES: Record<AnalysisEngineProfileId, string> = {
  auto: "Legacy",
  fast: "Default",
  balanced: "Stronger",
  deep: "Slower",
  custom: "Manual",
};

function applyTheme(theme: BoardTheme) {
  const root = document.documentElement;
  Object.values(BOARD_THEME_CLASSES).forEach((value) => root.classList.remove(value));
  root.classList.add(BOARD_THEME_CLASSES[theme]);
  root.setAttribute("data-board-theme", theme);

  const background = getBoardThemeBackground(theme);
  document.querySelectorAll("cg-board").forEach((node) => {
    const el = node as HTMLElement;
    el.style.setProperty("background", background, "important");
    el.style.setProperty("background-size", "25% 25%", "important");
  });
}

function getMatchingOpponentPreset(
  depth: number,
  timeMs: number,
): OpponentThinkingPresetId | "custom" {
  const match = OPPONENT_THINKING_PRESETS.find(
    (preset) => preset.depth === depth && preset.timeMs === timeMs,
  );
  return match ? match.id : "custom";
}

function metricLabel(value: number, unit: string) {
  return `${value}${unit}`;
}

function Section({
  title,
  eyebrow,
  children,
}: {
  title: string;
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-white/10 py-6 first:border-t-0 first:pt-0">
      <div className="mb-4">
        {eyebrow && (
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-200/70">
            {eyebrow}
          </div>
        )}
        <h2 className="text-base font-semibold text-white">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 rounded-md border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/85">
      <span>{label}</span>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
          checked
            ? "border-emerald-300/50 bg-emerald-400/80"
            : "border-white/15 bg-white/10"
        }`}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="sr-only"
        />
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${
            checked ? "left-6" : "left-1"
          }`}
        />
      </span>
    </label>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
  onBlur,
}: {
  label: string;
  value: string | number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 rounded-md border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/80">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className="h-9 w-24 rounded-md border border-white/15 bg-[#101010] px-2 text-right text-sm text-white outline-none focus:border-emerald-300/60"
      />
    </label>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("engine");
  const [theme, setTheme] = useState<BoardTheme>(() => {
    if (typeof window === "undefined") return defaultBoardTheme;
    const stored = localStorage.getItem(BOARD_THEME_KEY) as BoardTheme | null;
    return stored && BOARD_THEMES.includes(stored) ? stored : defaultBoardTheme;
  });
  const didMount = useRef(false);
  const [quickPlaySettings, setQuickPlaySettings] = useState<QuickPlaySettings>(
    defaultQuickPlaySettings,
  );
  const [analysisEngineSettings, setAnalysisEngineSettings] =
    useState<AnalysisEngineSettings>(defaultAnalysisEngineSettings);
  const [isMobileAnalysisProfile, setIsMobileAnalysisProfile] = useState(false);
  const [advancedThinkingOpen, setAdvancedThinkingOpen] = useState(false);
  const [numberDrafts, setNumberDrafts] = useState<
    Partial<Record<NumberDraftKey, string>>
  >({});

  const selectedAnalysisProfile = analysisEngineSettings.profile;
  const selectedOpponentProfile = useMemo(
    () =>
      getMatchingOpponentPreset(
        quickPlaySettings.analysisDepth,
        quickPlaySettings.analysisMoveTimeMs,
      ),
    [quickPlaySettings.analysisDepth, quickPlaySettings.analysisMoveTimeMs],
  );
  const resolvedAnalysisSettings = useMemo(
    () => resolveAnalysisEngineSettings(analysisEngineSettings, isMobileAnalysisProfile),
    [analysisEngineSettings, isMobileAnalysisProfile],
  );
  const isLikelyUnrealisticCombo =
    analysisEngineSettings.depth >= 22 && analysisEngineSettings.moveTimeMs <= 350;

  useEffect(() => {
    const handleThemeSync = () => {
      const stored = localStorage.getItem(BOARD_THEME_KEY) as BoardTheme | null;
      if (stored && BOARD_THEMES.includes(stored)) {
        setTheme(stored);
      }
    };
    window.addEventListener("board-theme-change", handleThemeSync);
    window.addEventListener("storage", handleThemeSync);
    return () => {
      window.removeEventListener("board-theme-change", handleThemeSync);
      window.removeEventListener("storage", handleThemeSync);
    };
  }, []);

  useEffect(() => {
    const syncQuickPlay = () => setQuickPlaySettings(readQuickPlaySettings());
    syncQuickPlay();
    window.addEventListener("quick-play-settings-change", syncQuickPlay);
    window.addEventListener("storage", syncQuickPlay);
    return () => {
      window.removeEventListener("quick-play-settings-change", syncQuickPlay);
      window.removeEventListener("storage", syncQuickPlay);
    };
  }, []);

  useEffect(() => {
    const mobileAnalysisMedia = window.matchMedia("(max-width: 900px)");
    const coarsePointerMedia = window.matchMedia("(pointer: coarse)");
    const syncMobileAnalysisProfile = () => {
      setIsMobileAnalysisProfile(resolveIsMobileAnalysisProfile(window));
    };
    syncMobileAnalysisProfile();
    mobileAnalysisMedia.addEventListener("change", syncMobileAnalysisProfile);
    coarsePointerMedia.addEventListener("change", syncMobileAnalysisProfile);
    return () => {
      mobileAnalysisMedia.removeEventListener("change", syncMobileAnalysisProfile);
      coarsePointerMedia.removeEventListener("change", syncMobileAnalysisProfile);
    };
  }, []);

  useEffect(() => {
    const syncAnalysisEngine = () => {
      setAnalysisEngineSettings(readAnalysisEngineSettings());
    };
    syncAnalysisEngine();
    window.addEventListener("analysis-engine-settings-change", syncAnalysisEngine);
    window.addEventListener("storage", syncAnalysisEngine);
    return () => {
      window.removeEventListener("analysis-engine-settings-change", syncAnalysisEngine);
      window.removeEventListener("storage", syncAnalysisEngine);
    };
  }, []);

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    localStorage.setItem(BOARD_THEME_KEY, theme);
    applyTheme(theme);
    window.dispatchEvent(new Event("board-theme-change"));
  }, [theme]);

  const updateQuickPlay = (patch: Partial<QuickPlaySettings>) => {
    const merged = writeQuickPlaySettings(patch);
    setQuickPlaySettings(merged);
  };

  const updateAnalysisEngine = (patch: Partial<AnalysisEngineSettings>) => {
    const merged = writeAnalysisEngineSettings(patch);
    setAnalysisEngineSettings(merged);
  };

  const numberInputValue = (key: NumberDraftKey, value: number) =>
    numberDrafts[key] ?? String(value);

  const setNumberDraft = (key: NumberDraftKey, value: string) => {
    setNumberDrafts((previous) => ({ ...previous, [key]: value }));
  };

  const clearNumberDraft = (key: NumberDraftKey) => {
    setNumberDrafts((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const handleQuickPlayNumberChange = (
    key: NumberDraftKey,
    raw: string,
    field: keyof Pick<QuickPlaySettings, "analysisDepth" | "analysisMoveTimeMs">,
  ) => {
    setNumberDraft(key, raw);
    if (raw.trim() === "") return;
    const value = Number(raw);
    if (Number.isFinite(value)) {
      updateQuickPlay({ [field]: value });
    }
  };

  const handleQuickPlayNumberBlur = (
    key: NumberDraftKey,
    field: keyof Pick<QuickPlaySettings, "analysisDepth" | "analysisMoveTimeMs">,
  ) => {
    const raw = numberDrafts[key];
    if (raw === undefined) return;
    const value = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(value)) {
      updateQuickPlay({ [field]: value });
    }
    clearNumberDraft(key);
  };

  const handleAnalysisNumberChange = (
    key: NumberDraftKey,
    raw: string,
    field: keyof Pick<
      AnalysisEngineSettings,
      "depth" | "moveTimeMs" | "computerReviewDepth" | "computerReviewTimeoutMs"
    >,
  ) => {
    setNumberDraft(key, raw);
    if (raw.trim() === "") return;
    const value = Number(raw);
    if (Number.isFinite(value)) {
      updateAnalysisEngine({ profile: "custom", [field]: value });
    }
  };

  const handleAnalysisNumberBlur = (
    key: NumberDraftKey,
    field: keyof Pick<
      AnalysisEngineSettings,
      "depth" | "moveTimeMs" | "computerReviewDepth" | "computerReviewTimeoutMs"
    >,
  ) => {
    const raw = numberDrafts[key];
    if (raw === undefined) return;
    const value = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(value)) {
      updateAnalysisEngine({ profile: "custom", [field]: value });
    }
    clearNumberDraft(key);
  };

  const handleAnalysisProfileChange = (profile: AnalysisEngineProfileId) => {
    if (profile === "custom") {
      setAdvancedThinkingOpen(true);
      updateAnalysisEngine({ ...resolvedAnalysisSettings, profile: "custom" });
      return;
    }
    if (profile === "auto") {
      setAdvancedThinkingOpen(false);
      updateAnalysisEngine({ profile: "auto" });
      return;
    }
    const preset = analysisEnginePresets.find((item) => item.id === profile);
    if (!preset) return;
    setAdvancedThinkingOpen(false);
    updateAnalysisEngine(preset.settings);
  };

  const handleOpponentPresetChange = (presetId: OpponentThinkingPresetId | "custom") => {
    if (presetId === "custom") return;
    const preset = OPPONENT_THINKING_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    updateQuickPlay({
      analysisDepth: preset.depth,
      analysisMoveTimeMs: preset.timeMs,
    });
  };

  const resetEngineDefaults = () => {
    const reset = writeAnalysisEngineSettings(defaultAnalysisEngineSettings);
    setAnalysisEngineSettings(reset);
    setAdvancedThinkingOpen(false);
  };

  const resetTrainingDefaults = () => {
    setQuickPlaySettings(writeQuickPlaySettings(defaultQuickPlaySettings));
  };

  const tabButtonClass = (tab: SettingsTab) =>
    `flex h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition ${
      activeTab === tab
        ? "bg-white text-black"
        : "bg-white/[0.04] text-white/70 hover:bg-white/[0.08] hover:text-white"
    }`;

  return (
    <div className="mx-auto max-w-6xl text-white">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Settings</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/55">
            Stockfish now starts light by default. Users can still raise depth when
            they want stronger analysis.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-md border border-emerald-300/25 bg-emerald-400/10 px-3 py-2 text-xs font-medium text-emerald-100">
          <Zap size={14} />
          Default: {metricLabel(resolvedAnalysisSettings.depth, " depth")} /{" "}
          {metricLabel(resolvedAnalysisSettings.moveTimeMs, " ms")}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="grid grid-cols-2 gap-2 self-start lg:sticky lg:top-6 lg:grid-cols-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={tabButtonClass(tab.id)}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="rounded-lg border border-white/10 bg-[#141414] p-5 sm:p-6">
          {activeTab === "engine" && (
            <>
              <Section title="Analysis speed" eyebrow="Stockfish">
                <div className="grid gap-3 md:grid-cols-4">
                  {analysisEnginePresets.map(
                    (presetDefinition) => {
                      const profile = presetDefinition.id;
                      const preset = presetDefinition.settings;
                      const selected = selectedAnalysisProfile === profile;
                      return (
                        <button
                          key={profile}
                          type="button"
                          onClick={() => handleAnalysisProfileChange(profile)}
                          className={`min-h-28 rounded-md border p-4 text-left transition ${
                            selected
                              ? "border-emerald-300/60 bg-emerald-300/10"
                              : "border-white/10 bg-white/[0.03] hover:border-white/25"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white">
                              {ENGINE_PROFILE_LABELS[profile]}
                            </span>
                            <span className="rounded bg-white/10 px-2 py-1 text-[11px] text-white/65">
                              {ENGINE_PROFILE_NOTES[profile]}
                            </span>
                          </div>
                          <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-white/60">
                            <span>{preset?.depth ?? resolvedAnalysisSettings.depth} depth</span>
                            <span>{preset?.moveTimeMs ?? resolvedAnalysisSettings.moveTimeMs} ms</span>
                            <span>{preset?.multiPv ?? resolvedAnalysisSettings.multiPv} lines</span>
                            <span>
                              review {preset?.computerReviewDepth ?? resolvedAnalysisSettings.computerReviewDepth}
                            </span>
                          </div>
                        </button>
                      );
                    },
                  )}
                  <button
                    type="button"
                    onClick={() => handleAnalysisProfileChange("custom")}
                    className={`min-h-28 rounded-md border p-4 text-left transition ${
                      selectedAnalysisProfile === "custom"
                        ? "border-emerald-300/60 bg-emerald-300/10"
                        : "border-white/10 bg-white/[0.03] hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">Custom</span>
                      <span className="rounded bg-white/10 px-2 py-1 text-[11px] text-white/65">
                        Manual
                      </span>
                    </div>
                    <div className="mt-4 text-xs text-white/60">
                      Tune depth, move time, and review timeout.
                    </div>
                  </button>
                </div>

                <div className="mt-4 grid gap-3 text-xs text-white/65 sm:grid-cols-4">
                  <div className="rounded-md border border-white/10 bg-[#101010] px-3 py-2">
                    <div className="text-white/45">Live depth</div>
                    <div className="mt-1 text-base text-white">{resolvedAnalysisSettings.depth}</div>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#101010] px-3 py-2">
                    <div className="text-white/45">Move time</div>
                    <div className="mt-1 text-base text-white">
                      {resolvedAnalysisSettings.moveTimeMs} ms
                    </div>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#101010] px-3 py-2">
                    <div className="text-white/45">Lines</div>
                    <div className="mt-1 text-base text-white">{resolvedAnalysisSettings.multiPv}</div>
                  </div>
                  <div className="rounded-md border border-white/10 bg-[#101010] px-3 py-2">
                    <div className="text-white/45">Review depth</div>
                    <div className="mt-1 text-base text-white">
                      {resolvedAnalysisSettings.computerReviewDepth}
                    </div>
                  </div>
                </div>
              </Section>

              <Section title="Optional Maia install" eyebrow="Human-like replies">
                <Maia2InstallCard
                  variant="inline"
                  respectDismissal={false}
                  allowDismiss={false}
                  title="Install Maia-2 for human-like replies"
                  description="Maia predicts human replies after you leave the game line. Install it in this browser or choose Stockfish during training. Setup is about 115 MB including the runtime."
                />
              </Section>

              <Section title="Custom engine controls">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const enabled = !advancedThinkingOpen;
                      setAdvancedThinkingOpen(enabled);
                      if (enabled && selectedAnalysisProfile !== "custom") {
                        updateAnalysisEngine({
                          ...resolvedAnalysisSettings,
                          profile: "custom",
                        });
                      }
                    }}
                    className="rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    {advancedThinkingOpen ? "Hide controls" : "Show controls"}
                  </button>
                  <button
                    type="button"
                    onClick={resetEngineDefaults}
                    className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <RotateCcw size={14} />
                    Reset
                  </button>
                </div>

                {advancedThinkingOpen && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <NumberField
                      label="Analysis depth"
                      min={8}
                      max={30}
                      value={numberInputValue("analysisDepth", analysisEngineSettings.depth)}
                      onChange={(value) =>
                        handleAnalysisNumberChange("analysisDepth", value, "depth")
                      }
                      onBlur={() => handleAnalysisNumberBlur("analysisDepth", "depth")}
                    />
                    <NumberField
                      label="Analysis time"
                      min={250}
                      max={8000}
                      step={50}
                      value={numberInputValue(
                        "analysisTimeMs",
                        analysisEngineSettings.moveTimeMs,
                      )}
                      onChange={(value) =>
                        handleAnalysisNumberChange("analysisTimeMs", value, "moveTimeMs")
                      }
                      onBlur={() =>
                        handleAnalysisNumberBlur("analysisTimeMs", "moveTimeMs")
                      }
                    />
                    <NumberField
                      label="Review depth"
                      min={12}
                      max={30}
                      value={numberInputValue(
                        "computerReviewDepth",
                        analysisEngineSettings.computerReviewDepth,
                      )}
                      onChange={(value) =>
                        handleAnalysisNumberChange(
                          "computerReviewDepth",
                          value,
                          "computerReviewDepth",
                        )
                      }
                      onBlur={() =>
                        handleAnalysisNumberBlur(
                          "computerReviewDepth",
                          "computerReviewDepth",
                        )
                      }
                    />
                    <NumberField
                      label="Review timeout"
                      min={3000}
                      max={30000}
                      step={500}
                      value={numberInputValue(
                        "computerReviewTimeoutMs",
                        analysisEngineSettings.computerReviewTimeoutMs,
                      )}
                      onChange={(value) =>
                        handleAnalysisNumberChange(
                          "computerReviewTimeoutMs",
                          value,
                          "computerReviewTimeoutMs",
                        )
                      }
                      onBlur={() =>
                        handleAnalysisNumberBlur(
                          "computerReviewTimeoutMs",
                          "computerReviewTimeoutMs",
                        )
                      }
                    />
                    {isLikelyUnrealisticCombo && (
                      <div className="md:col-span-2 rounded-md border border-yellow-300/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-100">
                        High depth with very low time can feel inconsistent.
                      </div>
                    )}
                  </div>
                )}
              </Section>
            </>
          )}

          {activeTab === "board" && (
            <>
              <Section title="Board colors" eyebrow="Appearance">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {BOARD_THEMES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setTheme(value)}
                      className={`rounded-md border p-3 text-left transition ${
                        theme === value
                          ? "border-emerald-300/60 bg-emerald-300/10"
                          : "border-white/10 bg-white/[0.03] hover:border-white/25"
                      }`}
                    >
                      <span className="grid aspect-square grid-cols-2 overflow-hidden rounded">
                        <span
                          style={{ backgroundColor: BOARD_THEME_SWATCHES[value].light }}
                        />
                        <span
                          style={{ backgroundColor: BOARD_THEME_SWATCHES[value].dark }}
                        />
                        <span
                          style={{ backgroundColor: BOARD_THEME_SWATCHES[value].dark }}
                        />
                        <span
                          style={{ backgroundColor: BOARD_THEME_SWATCHES[value].light }}
                        />
                      </span>
                      <span className="mt-3 block text-sm font-medium text-white">
                        {BOARD_THEME_LABELS[value]}
                      </span>
                      <span className="mt-1 flex gap-1">
                        <span
                          className="h-3 w-5 rounded-[2px] border border-white/15"
                          style={{ backgroundColor: BOARD_THEME_SWATCHES[value].light }}
                        />
                        <span
                          className="h-3 w-5 rounded-[2px] border border-white/15"
                          style={{ backgroundColor: BOARD_THEME_SWATCHES[value].dark }}
                        />
                      </span>
                    </button>
                  ))}
                </div>
              </Section>

              <Section title="Pieces">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {PIECE_SETS.map((pieceSet) => (
                    <div
                      key={pieceSet.id}
                      className="rounded-md border border-emerald-300/45 bg-emerald-300/10 p-4"
                    >
                      <div className="flex min-w-0 items-center gap-2 overflow-visible">
                        <PiecePreview label="White king preview" piece="king" />
                        <PiecePreview label="White knight preview" piece="knight" />
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <span className="text-sm font-medium text-white">{pieceSet.label}</span>
                        <span className="rounded bg-white/10 px-2 py-1 text-[11px] text-white/65">
                          {pieceSet.note}
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="rounded-md border border-dashed border-white/15 bg-white/[0.02] p-4 text-sm text-white/50">
                    More piece sets need bundled piece assets. Chessground only ships the
                    current set in this install.
                  </div>
                </div>
              </Section>

              <Section title="Board size">
                <button
                  type="button"
                  onClick={resetBoardResizePreference}
                  className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm font-medium text-white/85 hover:bg-white/10"
                >
                  <RotateCcw size={15} />
                  Reset board size
                </button>
              </Section>
            </>
          )}

          {activeTab === "training" && (
            <>
              <Section title="Quick Play">
                <div className="grid gap-3 md:grid-cols-2">
                  <NumberField
                    label="Required moves"
                    min={1}
                    max={8}
                    value={quickPlaySettings.requiredUserMovesDefault}
                    onChange={(value) =>
                      updateQuickPlay({ requiredUserMovesDefault: Number(value) })
                    }
                    onBlur={() => undefined}
                  />
                  <ToggleRow
                    label="Allow early stop"
                    checked={quickPlaySettings.allowEarlyStop}
                    onChange={(checked) => updateQuickPlay({ allowEarlyStop: checked })}
                  />
                  <ToggleRow
                    label="Autoplay master reveal"
                    checked={quickPlaySettings.autoPlayMasterLine}
                    onChange={(checked) =>
                      updateQuickPlay({ autoPlayMasterLine: checked })
                    }
                  />
                  <ToggleRow
                    label="Auto queen promotion"
                    checked={quickPlaySettings.autoQueenPromotion}
                    onChange={(checked) =>
                      updateQuickPlay({ autoQueenPromotion: checked })
                    }
                  />
                  <ToggleRow
                    label="Show best-move arrow"
                    checked={quickPlaySettings.showBestMoveArrow}
                    onChange={(checked) =>
                      updateQuickPlay({ showBestMoveArrow: checked })
                    }
                  />
                  <ToggleRow
                    label="Start flipped"
                    checked={quickPlaySettings.boardFlipped}
                    onChange={(checked) => updateQuickPlay({ boardFlipped: checked })}
                  />
                </div>
              </Section>

              <Section title="Fallback opponent speed" eyebrow="Stockfish fallback">
                <div className="grid gap-3 md:grid-cols-4">
                  {OPPONENT_THINKING_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleOpponentPresetChange(preset.id)}
                      className={`rounded-md border p-4 text-left transition ${
                        selectedOpponentProfile === preset.id
                          ? "border-emerald-300/60 bg-emerald-300/10"
                          : "border-white/10 bg-white/[0.03] hover:border-white/25"
                      }`}
                    >
                      <div className="font-semibold text-white">{preset.label}</div>
                      <div className="mt-3 text-xs text-white/60">
                        {preset.depth} depth / {preset.timeMs} ms
                      </div>
                    </button>
                  ))}
                </div>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <NumberField
                    label="Opponent depth"
                    min={8}
                    max={30}
                    value={numberInputValue("opponentDepth", quickPlaySettings.analysisDepth)}
                    onChange={(value) =>
                      handleQuickPlayNumberChange(
                        "opponentDepth",
                        value,
                        "analysisDepth",
                      )
                    }
                    onBlur={() =>
                      handleQuickPlayNumberBlur("opponentDepth", "analysisDepth")
                    }
                  />
                  <NumberField
                    label="Opponent time"
                    min={250}
                    max={8000}
                    step={50}
                    value={numberInputValue(
                      "opponentTimeMs",
                      quickPlaySettings.analysisMoveTimeMs,
                    )}
                    onChange={(value) =>
                      handleQuickPlayNumberChange(
                        "opponentTimeMs",
                        value,
                        "analysisMoveTimeMs",
                      )
                    }
                    onBlur={() =>
                      handleQuickPlayNumberBlur(
                        "opponentTimeMs",
                        "analysisMoveTimeMs",
                      )
                    }
                  />
                </div>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={resetTrainingDefaults}
                    className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <RotateCcw size={14} />
                    Reset training
                  </button>
                </div>
              </Section>
            </>
          )}

          {activeTab === "accounts" && <LichessAccountCard />}

          {activeTab === "data" && (
            <div className="grid gap-4">
              <StorageBackupCard />
              <AccountDataControls />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
