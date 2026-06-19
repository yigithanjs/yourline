function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeConfidenceInterval(
  averagePercent: number,
  sampleSize: number,
): number | null {
  if (!Number.isFinite(averagePercent)) return null;
  if (!Number.isFinite(sampleSize) || sampleSize < 2) return null;
  const p = clamp(averagePercent / 100, 0, 1);
  const z = 1.96;
  const margin = z * Math.sqrt((p * (1 - p)) / sampleSize) * 100;
  return round1(clamp(margin, 0, 50));
}

export function confidenceLabel(percent: number | undefined): "low" | "medium" | "high" {
  const value = percent ?? 0;
  if (value >= 75) return "high";
  if (value >= 45) return "medium";
  return "low";
}
