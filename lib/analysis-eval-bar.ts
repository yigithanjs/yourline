export function mapAnalysisScoreToEvalBarWhitePercent(scoreCp: number): number {
  const winPercent = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * scoreCp)) - 1);
  return Math.min(97, Math.max(3, winPercent));
}
