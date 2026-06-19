export type EvalDisplayPlayerColor = "white" | "black";

type SummaryEvalDisplayInput = {
  startEvalCp: number | null;
  endEvalCp: number | null;
  summaryTerminalPosition: boolean;
  playerColor: EvalDisplayPlayerColor;
};

type SummaryEvalDisplay = {
  startWhitePovCp: number | null;
  endWhitePovCp: number | null;
  startLabel: string;
  endLabel: string;
};

export function formatEvalScoreCp(scoreCp: number | null): string {
  if (scoreCp === null) return "0.0";
  const rounded = Number((scoreCp / 100).toFixed(1));
  if (Object.is(rounded, -0) || rounded === 0) return "0.0";
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)}`;
}

export function buildSummaryEvalDisplay(input: SummaryEvalDisplayInput): SummaryEvalDisplay {
  // Visible summary eval values are intentionally always white POV.
  void input.playerColor;
  const startWhitePovCp = input.startEvalCp;
  const endWhitePovCp = input.endEvalCp;

  return {
    startWhitePovCp,
    endWhitePovCp,
    startLabel: formatEvalScoreCp(startWhitePovCp),
    endLabel: input.summaryTerminalPosition ? "-" : formatEvalScoreCp(endWhitePovCp),
  };
}
