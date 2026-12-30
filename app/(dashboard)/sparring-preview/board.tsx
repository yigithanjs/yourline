import { useEffect, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundKey,
} from "@/components/chessboard/chessground-runtime";
type Props = {
  fen: string;
  side: "white" | "black";
  onPlay?: (uci: string) => void;
  last?: string;
};
export function Board({ fen, side, onPlay, last }: Props) {
  const target = useRef<HTMLDivElement>(null),
    api = useRef<ChessgroundApi | null>(null);
  const [pending, setPending] = useState("");
  useEffect(() => {
    const board = Chessground(target.current!, {
      animation: { duration: 240 },
      premovable: { enabled: false },
      drawable: { enabled: true },
      autoCastle: true,
    });
    api.current = board;
    return () => {
      board.destroy();
      api.current = null;
    };
  }, []);
  useEffect(() => {
    const b = new Chess(fen),
      dests = new Map<ChessgroundKey, ChessgroundKey[]>();
    for (const m of b.moves({ verbose: true }))
      dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
    api.current?.set({
      fen,
      orientation: side,
      turnColor: b.turn() === "w" ? "white" : "black",
      check: b.inCheck(),
      lastMove: last
        ? [last.slice(0, 2) as Square, last.slice(2, 4) as Square]
        : undefined,
      movable: {
        free: false,
        color: onPlay ? side : undefined,
        dests: onPlay ? dests : new Map(),
        rookCastle: false,
        events: {
          after: (from, to) => {
            if (b.get(from as Square)?.type === "p" && /[18]$/.test(to))
              setPending(from + to);
            else onPlay?.(from + to);
          },
        },
      },
    });
  }, [fen, side, onPlay, last]);
  return (
    <div className="rsBoard">
      <div className="rsMount" ref={target} />
      {pending && (
        <div className="rsPromote">
          {["q", "r", "b", "n"].map((p, i) => (
            <button
              key={p}
              onClick={() => {
                onPlay?.(pending + p);
                setPending("");
              }}
            >
              {["Queen", "Rook", "Bishop", "Knight"][i]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
