"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PromotionPicker } from "@/components/chess/promotion-picker";
import { Chess } from "chess.js";
import {
  Chessground,
  type ChessgroundApi,
  type ChessgroundKey as Key,
} from "@/components/chessboard/chessground-runtime";
import type { DrawShape } from "chessground/draw";
import type { Mark } from "@/lib/course/model";

export function Board({
  shell,
  ground,
  fen,
  side,
  last,
  marks,
  onMove,
  onDraw,
  children,
  dim = false,
  cueTurn = false,
}: {
  shell?: React.RefObject<HTMLDivElement | null>;
  ground?: React.RefObject<ChessgroundApi | null>;
  fen: string;
  side: "white" | "black";
  last?: string;
  marks: Mark[];
  onMove?: (san: string) => void;
  onDraw?: (m: Mark[]) => void;
  children?: React.ReactNode;
  dim?: boolean;
  cueTurn?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null),
    api = useRef<ChessgroundApi | null>(null);
  const initial = useRef({ fen, orientation: side });
  const [choices, setChoices] = useState<{
    to: string;
    fen: string;
    legal: string[];
  }>();
  const move = useRef(onMove),
    draw = useRef(onDraw);
  useLayoutEffect(() => {
    move.current = onMove;
    draw.current = onDraw;
  });
  useLayoutEffect(() => {
    const board = Chessground(host.current!, {
      // A scene starts at its own position. Never animate from the initial array.
      ...initial.current,
      coordinates: true,
      // A click should select the piece without centring it on the pointer.
      draggable: { autoDistance: false, distance: 5 },
      movable: { free: false },
      premovable: { enabled: false },
      drawable: {
        enabled: true,
        onChange: (shapes) =>
          draw.current?.(
            shapes.map(({ orig, dest, brush }) => ({
              orig,
              dest,
              brush: (brush as Mark["brush"]) ?? "green",
            })),
          ),
      },
      animation: { duration: 210, enabled: true },
    });
    api.current = board;
    if (ground) ground.current = board;
    return () => {
      if (ground) ground.current = null;
      board.destroy();
      api.current = null;
    };
  }, [ground]);
  const active = !!onMove;
  useLayoutEffect(() => {
    if (choices && choices.fen === fen && active) return;
    const ch = new Chess(fen),
      dests = new Map<Key, Key[]>();
    if (active)
      for (const m of ch.moves({ verbose: true }))
        dests.set(m.from, [...(dests.get(m.from) ?? []), m.to]);
    const color = ch.turn() === "w" ? "white" : "black";
    api.current?.set({
      // A drag may already have put every piece where it belongs.
      ...(api.current.getFen() === fen.split(" ")[0] ? {} : { fen }),
      orientation: side,
      lastMove: last
        ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key]
        : undefined,
      turnColor: color,
      check: ch.inCheck(),
      movable: {
        color: active ? color : undefined,
        dests,
        events: {
          after: (a, b) => {
            const legal = ch
              .moves({ verbose: true })
              .filter((m) => m.from === a && m.to === b)
              .map((m) => m.san);
            if (legal.length > 1) setChoices({ to: b, fen, legal });
            else if (legal[0]) move.current?.(legal[0]);
          },
        },
      },
    });
    api.current?.setShapes([]);
  }, [fen, side, last, active, choices]);
  const serialized = JSON.stringify(marks);
  useEffect(() => {
    const shapes = (JSON.parse(serialized) as DrawShape[]).map((shape) =>
      shape.piece ? { orig: shape.orig, piece: shape.piece } : shape,
    );
    if (draw.current) api.current?.setShapes(shapes);
    else api.current?.setAutoShapes(shapes);
  }, [serialized, fen, side, active]);
  return (
    <div
      ref={shell}
      className={"courseBoard" + (dim ? " alternate" : "")}
      data-your-turn={cueTurn && active && !choices ? "" : undefined}
    >
      <div ref={host} />
      {children}
      {choices && choices.fen === fen && active && (
        <PromotionPicker
          ground={api}
          orientation={side}
          color={fen.split(" ")[1] === "w" ? "white" : "black"}
          to={choices.to}
          onCancel={() => {
            setChoices(undefined);
          }}
          onSelect={(piece) => {
            const san = choices.legal.find((m) =>
              m.includes("=" + piece.toUpperCase()),
            );
            setChoices(undefined);
            if (san) onMove?.(san);
          }}
        />
      )}
    </div>
  );
}
