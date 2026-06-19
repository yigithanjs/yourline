import { canUseClientStorage } from "@/lib/client-storage";
import {
  readSchema,
  registerStorageSchema,
  writeSchema,
  type StorageSchema,
} from "@/lib/storage-registry";

export const ANALYSIS_ENGINE_SETTINGS_KEY = "yourline.analysisEngineSettings" as const;

export type AnalysisEngineProfileId = "auto" | "fast" | "balanced" | "deep" | "custom";

export type AnalysisEngineSettings = {
  profile: AnalysisEngineProfileId;
  depth: number;
  moveTimeMs: number;
  computerReviewDepth: number;
  computerReviewTimeoutMs: number;
};

export type ResolvedAnalysisEngineSettings = Omit<AnalysisEngineSettings, "profile"> & {
  profile: Exclude<AnalysisEngineProfileId, "auto">;
  multiPv: number;
};

export type AnalysisEnginePreset = {
  id: Exclude<AnalysisEngineProfileId, "auto" | "custom">;
  label: string;
  settings: ResolvedAnalysisEngineSettings;
};

export const analysisEnginePresets: AnalysisEnginePreset[] = [
  {
    id: "fast",
    label: "Fast",
    settings: {
      profile: "fast",
      depth: 10,
      moveTimeMs: 250,
      multiPv: 1,
      computerReviewDepth: 14,
      computerReviewTimeoutMs: 5_000,
    },
  },
  {
    id: "balanced",
    label: "Balanced",
    settings: {
      profile: "balanced",
      depth: 14,
      moveTimeMs: 500,
      multiPv: 2,
      computerReviewDepth: 16,
      computerReviewTimeoutMs: 7_000,
    },
  },
  {
    id: "deep",
    label: "Deep",
    settings: {
      profile: "deep",
      depth: 18,
      moveTimeMs: 900,
      multiPv: 3,
      computerReviewDepth: 20,
      computerReviewTimeoutMs: 12_000,
    },
  },
];

const fastAnalysisPreset = analysisEnginePresets[0]!;
const balancedAnalysisPreset = analysisEnginePresets[1]!;

export const defaultAnalysisEngineSettings: AnalysisEngineSettings = {
  profile: "fast",
  depth: fastAnalysisPreset.settings.depth,
  moveTimeMs: fastAnalysisPreset.settings.moveTimeMs,
  computerReviewDepth: fastAnalysisPreset.settings.computerReviewDepth,
  computerReviewTimeoutMs: fastAnalysisPreset.settings.computerReviewTimeoutMs,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isAnalysisEngineProfileId(value: unknown): value is AnalysisEngineProfileId {
  return (
    value === "auto" ||
    value === "fast" ||
    value === "balanced" ||
    value === "deep" ||
    value === "custom"
  );
}

function isAnalysisEngineSettings(value: unknown): value is AnalysisEngineSettings {
  if (!isRecord(value)) return false;
  return (
    isAnalysisEngineProfileId(value.profile) &&
    isFiniteNumber(value.depth) &&
    isFiniteNumber(value.moveTimeMs) &&
    isFiniteNumber(value.computerReviewDepth) &&
    isFiniteNumber(value.computerReviewTimeoutMs)
  );
}

function clampInt(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function presetForProfile(
  profile: AnalysisEngineProfileId,
): AnalysisEnginePreset | undefined {
  return analysisEnginePresets.find((preset) => preset.id === profile);
}

export function sanitizeAnalysisEngineSettings(
  value: Partial<AnalysisEngineSettings> | null | undefined,
): AnalysisEngineSettings {
  const requestedProfile = isAnalysisEngineProfileId(value?.profile)
    ? value.profile
    : defaultAnalysisEngineSettings.profile;
  const normalizedProfile = requestedProfile === "auto" ? "fast" : requestedProfile;
  const preset = presetForProfile(normalizedProfile);
  const base = {
    ...defaultAnalysisEngineSettings,
    ...(preset?.settings ?? {}),
    ...(value ?? {}),
    profile: normalizedProfile,
  };

  return {
    profile: normalizedProfile,
    depth: clampInt(base.depth, 8, 30),
    moveTimeMs: clampInt(base.moveTimeMs, 250, 8_000),
    computerReviewDepth: clampInt(base.computerReviewDepth, 12, 30),
    computerReviewTimeoutMs: clampInt(base.computerReviewTimeoutMs, 3_000, 30_000),
  };
}

function migrateAnalysisEngineSettings(value: unknown): AnalysisEngineSettings | null {
  if (!isRecord(value)) return null;
  const source = isRecord(value.data) ? value.data : value;
  const migrated: Partial<AnalysisEngineSettings> = {};

  if (isAnalysisEngineProfileId(source.profile)) {
    migrated.profile = source.profile;
  }
  if (isFiniteNumber(source.depth)) {
    migrated.depth = source.depth;
  } else if (isFiniteNumber(source.analysisDepth)) {
    migrated.depth = source.analysisDepth;
  }
  if (isFiniteNumber(source.moveTimeMs)) {
    migrated.moveTimeMs = source.moveTimeMs;
  } else if (isFiniteNumber(source.analysisMoveTimeMs)) {
    migrated.moveTimeMs = source.analysisMoveTimeMs;
  }
  if (isFiniteNumber(source.computerReviewDepth)) {
    migrated.computerReviewDepth = source.computerReviewDepth;
  }
  if (isFiniteNumber(source.computerReviewTimeoutMs)) {
    migrated.computerReviewTimeoutMs = source.computerReviewTimeoutMs;
  }

  return sanitizeAnalysisEngineSettings(migrated);
}

const analysisEngineSettingsSchema: StorageSchema<AnalysisEngineSettings> = {
  id: "analysis_engine_settings",
  key: ANALYSIS_ENGINE_SETTINGS_KEY,
  version: 1,
  fallback: defaultAnalysisEngineSettings,
  validate: isAnalysisEngineSettings,
  migrate: migrateAnalysisEngineSettings,
};

registerStorageSchema(analysisEngineSettingsSchema);

export function resolveAnalysisEngineSettings(
  settings: AnalysisEngineSettings,
  isMobileProfile: boolean,
): ResolvedAnalysisEngineSettings {
  void isMobileProfile;
  if (settings.profile === "auto") {
    return fastAnalysisPreset.settings;
  }
  const preset = presetForProfile(settings.profile);
  if (preset) return preset.settings;
  const sanitized = sanitizeAnalysisEngineSettings(settings);
  return {
    profile: "custom",
    depth: sanitized.depth,
    moveTimeMs: sanitized.moveTimeMs,
    multiPv: balancedAnalysisPreset.settings.multiPv,
    computerReviewDepth: sanitized.computerReviewDepth,
    computerReviewTimeoutMs: sanitized.computerReviewTimeoutMs,
  };
}

export function readAnalysisEngineSettings(): AnalysisEngineSettings {
  if (!canUseClientStorage()) return defaultAnalysisEngineSettings;
  const parsed = readSchema(analysisEngineSettingsSchema);
  return sanitizeAnalysisEngineSettings(parsed);
}

export function writeAnalysisEngineSettings(next: Partial<AnalysisEngineSettings>) {
  if (!canUseClientStorage()) return defaultAnalysisEngineSettings;
  const merged = sanitizeAnalysisEngineSettings({
    ...readAnalysisEngineSettings(),
    ...next,
  });
  writeSchema(analysisEngineSettingsSchema, merged);
  window.dispatchEvent(new Event("analysis-engine-settings-change"));
  return merged;
}
