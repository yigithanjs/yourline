"use client";

import type { PromotionPiece } from "@/lib/promotion";

type PromotionPickerProps = {
  open: boolean;
  color: "white" | "black";
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
};

const PIECE_LABEL: Record<PromotionPiece, string> = {
  q: "Queen",
  r: "Rook",
  b: "Bishop",
  n: "Knight",
};

const WHITE_PIECE_ICON: Record<PromotionPiece, string> = {
  q: "♕",
  r: "♖",
  b: "♗",
  n: "♘",
};

const BLACK_PIECE_ICON: Record<PromotionPiece, string> = {
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
};

export function PromotionPicker({
  open,
  color,
  onSelect,
  onCancel,
}: PromotionPickerProps) {
  if (!open) return null;
  const icons = color === "white" ? WHITE_PIECE_ICON : BLACK_PIECE_ICON;

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-xs rounded-xl border border-white/15 bg-[#121212] p-4 shadow-2xl">
        <div className="mb-3">
          <p className="text-[11px] uppercase tracking-[0.1em] text-white/55">Promotion</p>
          <h3 className="mt-1 text-base font-semibold text-white">
            Choose promotion for {color}
          </h3>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(["q", "r", "b", "n"] as PromotionPiece[]).map((piece) => (
            <button
              key={piece}
              type="button"
              onClick={() => onSelect(piece)}
              aria-label={`Promote to ${PIECE_LABEL[piece]}`}
              className="rounded-md border border-white/15 bg-white/5 px-3 py-2 text-sm text-white/90 hover:bg-white/10"
            >
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className="text-base leading-none text-white">
                  {icons[piece]}
                </span>
                <span>{PIECE_LABEL[piece]}</span>
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-3 w-full rounded-md border border-white/15 bg-transparent px-3 py-2 text-xs uppercase tracking-[0.08em] text-white/70 hover:bg-white/5"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
