"use client";

import {
  createElement,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import type { ChessgroundApi } from "@/components/chessboard/chessground-runtime";
import type { PromotionPiece } from "@/lib/promotion";
import "./promotion.css";

const pieces = { q: "Queen", n: "Knight", r: "Rook", b: "Bishop" } as const;
type Props = {
  ground: RefObject<ChessgroundApi | null>;
  to?: string;
  color: "white" | "black";
  orientation: "white" | "black";
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
};

export function PromotionPicker({
  ground,
  to,
  color,
  orientation,
  onSelect,
  onCancel,
}: Props) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const cancel = useRef(onCancel);
  useLayoutEffect(() => {
    cancel.current = onCancel;
  });
  useLayoutEffect(() => {
    if (!to) return;
    const element = ground.current?.state.dom.elements.board.parentElement;
    if (!element) return;
    setHost(element);
    const previous = document.activeElement;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cancel.current();
      } else if (e.key.startsWith("Arrow")) {
        e.stopPropagation();
        e.preventDefault();
        const choices = Array.from(
          menu.current?.querySelectorAll("button") ?? [],
        );
        const dir = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
        choices[
          (choices.indexOf(document.activeElement as HTMLButtonElement) +
            dir * (color === orientation ? 1 : -1) +
            4) %
            4
        ]?.focus();
      }
    };
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) cancel.current();
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("pointerdown", outside, true);
      if (previous instanceof HTMLElement)
        previous.focus({ preventScroll: true });
    };
  }, [ground, to, orientation, color]);
  useLayoutEffect(() => {
    if (to)
      menu.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [host, to]);
  if (!host || !to) return null;
  const file = to.charCodeAt(0) - 97;
  return createPortal(
    <div
      ref={menu}
      className="promotionShade"
      role="dialog"
      aria-label="Promote pawn"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      {(Object.keys(pieces) as PromotionPiece[]).map((piece, i) => (
        <button
          key={piece}
          type="button"
          aria-label={"Promote to " + pieces[piece]}
          onClick={() => onSelect(piece)}
          style={{
            left: (orientation === "white" ? file : 7 - file) * 12.5 + "%",
            top: (orientation === color ? i : 7 - i) * 12.5 + "%",
          }}
        >
          {createElement("piece", {
            className: pieces[piece].toLowerCase() + " " + color,
            "aria-hidden": true,
          })}
        </button>
      ))}
    </div>,
    host,
  );
}
