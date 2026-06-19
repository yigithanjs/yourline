import { Chess } from "chess.js";

type PlayerColor = "white" | "black";

function parseUciMove(uci: string): { from: string; to: string; promotion?: string } | null {
  const normalized = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(normalized)) {
    return null;
  }
  const promotion = normalized.length === 5 ? normalized[4] : undefined;
  return {
    from: normalized.slice(0, 2),
    to: normalized.slice(2, 4),
    promotion,
  };
}

export function countCanonicalMasterReplayPlies(params: {
  baseFen: string;
  masterLineUci: readonly string[];
  playerColor: PlayerColor;
  requiredUserMoves: number;
}): number {
  const chess = new Chess();
  try {
    chess.load(params.baseFen);
  } catch {
    return 0;
  }

  const targetUserMoves = Math.max(1, Math.floor(params.requiredUserMoves));
  const playerTurn = params.playerColor === "white" ? "w" : "b";
  let playerMoveCount = 0;
  let replayPlies = 0;

  for (const uci of params.masterLineUci) {
    const parsed = parseUciMove(uci);
    if (!parsed) break;

    const turnBefore = chess.turn();
    const applied = chess.move({
      from: parsed.from,
      to: parsed.to,
      promotion: parsed.promotion,
    });
    if (!applied) break;

    replayPlies += 1;

    if (turnBefore === playerTurn) {
      playerMoveCount += 1;
      if (playerMoveCount >= targetUserMoves) {
        break;
      }
    }
  }

  return replayPlies;
}
