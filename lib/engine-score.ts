export type EngineScore = {
  cp: number | null;
  mateIn: number | null;
  normalizedCp: number | null;
  source: "cp" | "mate" | "none";
  multiPv: number | null;
  depth: number | null;
  pvFirstMoveUci: string | null;
  pvUci: string[];
};

const MAX_MATE_PSEUDO_CP = 2800;
const MIN_MATE_PSEUDO_CP = 1200;
const MATE_STEP_CP = 70;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function mateToPseudoCp(mateIn: number): number {
  const sign = mateIn >= 0 ? 1 : -1;
  const distance = clamp(Math.abs(Math.trunc(mateIn)), 1, 64);
  const magnitude = clamp(
    MAX_MATE_PSEUDO_CP - (distance - 1) * MATE_STEP_CP,
    MIN_MATE_PSEUDO_CP,
    MAX_MATE_PSEUDO_CP,
  );
  return sign * magnitude;
}

export function parseEngineScoreLine(line: string): EngineScore | null {
  const multiPvMatch = line.match(/\bmultipv\s+(\d+)/i);
  const depthMatch = line.match(/\bdepth\s+(\d+)/i);
  const pvFirstMoveMatch = line.match(/\spv\s+([a-h][1-8][a-h][1-8][qrbn]?)/i);
  const pvUci = parseEnginePvMoves(line);
  const multiPv = multiPvMatch?.[1] ? Number(multiPvMatch[1]) : null;
  const depth = depthMatch?.[1] ? Number(depthMatch[1]) : null;
  const pvFirstMoveUci = pvFirstMoveMatch?.[1]?.toLowerCase() ?? null;
  const safeMultiPv = Number.isFinite(multiPv) ? (multiPv as number) : null;
  const safeDepth = Number.isFinite(depth) ? (depth as number) : null;

  const cpMatch = line.match(/score cp (-?\d+)/);
  if (cpMatch?.[1]) {
    const cp = Number(cpMatch[1]);
    if (!Number.isFinite(cp)) {
      return {
        cp: null,
        mateIn: null,
        normalizedCp: null,
        source: "none",
        multiPv: safeMultiPv,
        depth: safeDepth,
        pvFirstMoveUci,
        pvUci,
      };
    }
    return {
      cp,
      mateIn: null,
      normalizedCp: cp,
      source: "cp",
      multiPv: safeMultiPv,
      depth: safeDepth,
      pvFirstMoveUci,
      pvUci,
    };
  }

  const mateMatch = line.match(/score mate (-?\d+)/);
  if (mateMatch?.[1]) {
    const mateIn = Number(mateMatch[1]);
    if (!Number.isFinite(mateIn)) {
      return {
        cp: null,
        mateIn: null,
        normalizedCp: null,
        source: "none",
        multiPv: safeMultiPv,
        depth: safeDepth,
        pvFirstMoveUci,
        pvUci,
      };
    }
    return {
      cp: null,
      mateIn,
      normalizedCp: mateToPseudoCp(mateIn),
      source: "mate",
      multiPv: safeMultiPv,
      depth: safeDepth,
      pvFirstMoveUci,
      pvUci,
    };
  }

  return null;
}

export function parseEnginePvMoves(line: string): string[] {
  const match = line.match(/\spv\s+(.+)$/i);
  if (!match?.[1]) return [];
  return match[1]
    .trim()
    .split(/\s+/)
    .map((move) => move.toLowerCase());
}
