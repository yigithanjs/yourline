import { canUseClientStorage } from "@/lib/client-storage";
import {
  readSchema,
  registerStorageSchema,
  writeSchema,
  type StorageSchema,
} from "@/lib/storage-registry";

export const QUICK_PLAY_SETTINGS_KEY = "yourline.quickPlaySettings" as const;

export type QuickPlaySettings = {
  requiredUserMovesDefault: number;
  allowEarlyStop: boolean;
  autoPlayMasterLine: boolean;
  autoQueenPromotion: boolean;
  analysisDepth: number;
  analysisMoveTimeMs: number;
  showBestMoveArrow: boolean;
  boardFlipped: boolean;
};

export const defaultQuickPlaySettings: QuickPlaySettings = {
  requiredUserMovesDefault: 4,
  allowEarlyStop: true,
  autoPlayMasterLine: false,
  autoQueenPromotion: false,
  analysisDepth: 10,
  analysisMoveTimeMs: 300,
  showBestMoveArrow: true,
  boardFlipped: false,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isQuickPlaySettings(value: unknown): value is QuickPlaySettings {
  if (!isRecord(value)) return false;
  return (
    isFiniteNumber(value.requiredUserMovesDefault) &&
    typeof value.allowEarlyStop === "boolean" &&
    typeof value.autoPlayMasterLine === "boolean" &&
    typeof value.autoQueenPromotion === "boolean" &&
    isFiniteNumber(value.analysisDepth) &&
    isFiniteNumber(value.analysisMoveTimeMs) &&
    typeof value.showBestMoveArrow === "boolean" &&
    typeof value.boardFlipped === "boolean"
  );
}

const quickPlaySettingsSchema: StorageSchema<QuickPlaySettings> = {
  id: "quick_play_settings",
  key: QUICK_PLAY_SETTINGS_KEY,
  version: 3,
  fallback: defaultQuickPlaySettings,
  validate: isQuickPlaySettings,
  migrate: (value) => {
    if (!isRecord(value)) return null;
    if ("data" in value) {
      return sanitizeQuickPlaySettings(value.data as Partial<QuickPlaySettings>);
    }
    return sanitizeQuickPlaySettings(value as Partial<QuickPlaySettings>);
  },
};

registerStorageSchema(quickPlaySettingsSchema);

function clampInt(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function sanitizeQuickPlaySettings(
  value: Partial<QuickPlaySettings> | null | undefined,
): QuickPlaySettings {
  const base = {
    ...defaultQuickPlaySettings,
    ...(value ?? {}),
  };
  return {
    requiredUserMovesDefault: clampInt(base.requiredUserMovesDefault, 1, 8),
    allowEarlyStop: Boolean(base.allowEarlyStop),
    autoPlayMasterLine: Boolean(base.autoPlayMasterLine),
    autoQueenPromotion: Boolean(base.autoQueenPromotion),
    analysisDepth: clampInt(base.analysisDepth, 8, 30),
    analysisMoveTimeMs: clampInt(base.analysisMoveTimeMs, 250, 8000),
    showBestMoveArrow: Boolean(base.showBestMoveArrow),
    boardFlipped: Boolean(base.boardFlipped),
  };
}

export function readQuickPlaySettings(): QuickPlaySettings {
  if (!canUseClientStorage()) return defaultQuickPlaySettings;
  const parsed = readSchema(quickPlaySettingsSchema);
  return sanitizeQuickPlaySettings(parsed);
}

export function writeQuickPlaySettings(next: Partial<QuickPlaySettings>) {
  if (!canUseClientStorage()) return defaultQuickPlaySettings;
  const merged = sanitizeQuickPlaySettings({
    ...readQuickPlaySettings(),
    ...next,
  });
  writeSchema(quickPlaySettingsSchema, merged);
  window.dispatchEvent(new Event("quick-play-settings-change"));
  return merged;
}
