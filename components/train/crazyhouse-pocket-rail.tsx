"use client";

import { createElement, useRef, type PointerEvent as ReactPointerEvent } from "react";

import type {
  VariantLegalDropDestinations,
  VariantPocketRole,
  VariantPocketState,
  VariantSide,
} from "@/lib/variants/variant-runtime-types";

const POCKET_ROLES: VariantPocketRole[] = ["queen", "rook", "bishop", "knight", "pawn"];

type CrazyhousePocketRailProps = {
  legalDrops: VariantLegalDropDestinations;
  onDragRole?: (role: VariantPocketRole, event: ReactPointerEvent<HTMLButtonElement>) => void;
  onSelectRole: (role: VariantPocketRole | null) => void;
  orientation: VariantSide;
  pockets: VariantPocketState;
  selectedRole: VariantPocketRole | null;
  sideToMove: VariantSide;
};

function PocketHalf({
  horizontal = false,
  interactive,
  legalDrops,
  onSelectRole,
  onDragRole,
  pocket,
  selectedRole,
  side,
}: {
  horizontal?: boolean;
  interactive: boolean;
  legalDrops: VariantLegalDropDestinations;
  onSelectRole: (role: VariantPocketRole | null) => void;
  onDragRole?: (role: VariantPocketRole, event: ReactPointerEvent<HTMLButtonElement>) => void;
  pocket: VariantPocketState[VariantSide];
  selectedRole: VariantPocketRole | null;
  side: VariantSide;
}) {
  // Chessground cancels touchend during drags, which suppresses the click
  // needed for tap-to-select. Start a touch drag only after real movement.
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  return (
    <div
      aria-label={`${side} pocket`}
      className={`min-h-0 flex-1 ${
        horizontal
          ? "grid h-14 grid-cols-5 items-center px-1"
          : "grid grid-rows-5 items-center"
      }`}
      data-crazyhouse-pocket-side={side}
    >
      {POCKET_ROLES.map((role) => {
          const visible = pocket[role] > 0;
          const legal = interactive && legalDrops[role].length > 0;
          const selected = legal && selectedRole === role;
          return (
            <button
              key={role}
              type="button"
              aria-label={`${side} ${role}, ${pocket[role]} in pocket`}
              aria-pressed={selected}
              disabled={!legal || !visible}
              className={`relative isolate flex items-center justify-center justify-self-center transition ${
                horizontal ? "h-12 w-12" : "h-full max-h-16 w-full"
              } ${
                legal ? "touch-none select-none" : ""
              } ${
                visible ? "visible" : "invisible"
              } ${
                selected
                  ? "scale-110 drop-shadow-[0_0_8px_rgba(110,231,183,0.9)]"
                  : legal
                    ? "hover:scale-110"
                    : "cursor-default opacity-70"
              }`}
              onClick={() => onSelectRole(selected ? null : role)}
              onPointerDown={(event) => {
                if (!legal || !event.isPrimary || event.button !== 0) return;
                if (event.pointerType === "touch") {
                  touch.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                } else onDragRole?.(role, event);
              }}
              onPointerMove={(event) => {
                const start = touch.current;
                if (!legal || !start || start.id !== event.pointerId) return;
                if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) return;
                touch.current = null;
                onDragRole?.(role, event);
              }}
              onPointerUp={() => { touch.current = null; }}
              onPointerCancel={() => { touch.current = null; }}
            >
              <span
                aria-hidden
                className="cg-wrap pointer-events-none relative block overflow-hidden"
                style={{
                  height: horizontal ? 46 : "min(9cqh, 60px)",
                  position: "relative",
                  width: horizontal ? 46 : "min(9cqh, 60px)",
                }}
              >
                {createElement("piece", {
                  className: `${role} ${side}`,
                  style: {
                    backgroundPosition: "center",
                    backgroundSize: "contain",
                    height: "100%",
                    inset: 0,
                    position: "absolute",
                    transform: "none",
                    width: "100%",
                  },
                })}
              </span>
              {pocket[role] > 1 ? (
                <span className="absolute right-0 top-0 z-20 grid h-5 min-w-5 place-items-center rounded-full bg-emerald-400 px-1 text-[11px] font-black leading-none text-black shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                  {pocket[role]}
                </span>
              ) : null}
            </button>
          );
        })}
    </div>
  );
}

export function CrazyhousePocketRail(props: CrazyhousePocketRailProps) {
  const topSide: VariantSide = props.orientation === "white" ? "black" : "white";
  const bottomSide: VariantSide = topSide === "white" ? "black" : "white";

  return (
    <aside
      aria-label="Crazyhouse pockets"
      className="hidden w-20 shrink-0 flex-col overflow-hidden md:flex"
      // The board sets the rail height. Ten fixed-size slots used to stretch
      // the board vertically and move the touch targets away from the pieces.
      style={{ containerType: "size" }}
      data-crazyhouse-pocket-rail
    >
      <PocketHalf
        interactive={props.sideToMove === topSide}
        legalDrops={props.legalDrops}
        onSelectRole={props.onSelectRole}
        onDragRole={props.onDragRole}
        pocket={props.pockets[topSide]}
        selectedRole={props.selectedRole}
        side={topSide}
      />
      <PocketHalf
        interactive={props.sideToMove === bottomSide}
        legalDrops={props.legalDrops}
        onSelectRole={props.onSelectRole}
        onDragRole={props.onDragRole}
        pocket={props.pockets[bottomSide]}
        selectedRole={props.selectedRole}
        side={bottomSide}
      />
    </aside>
  );
}

export function CrazyhousePocketRow({
  position,
  ...props
}: CrazyhousePocketRailProps & { position: "bottom" | "top" }) {
  const topSide: VariantSide = props.orientation === "white" ? "black" : "white";
  const side = position === "top" ? topSide : topSide === "white" ? "black" : "white";

  return (
    <div
      aria-label={`${position} Crazyhouse mobile pocket`}
      className="md:hidden"
      data-crazyhouse-pocket-row={position}
    >
      <PocketHalf
        horizontal
        interactive={props.sideToMove === side}
        legalDrops={props.legalDrops}
        onSelectRole={props.onSelectRole}
        onDragRole={props.onDragRole}
        pocket={props.pockets[side]}
        selectedRole={props.selectedRole}
        side={side}
      />
    </div>
  );
}

export function CrazyhousePocketRows(props: CrazyhousePocketRailProps) {
  return (
    <div data-crazyhouse-pocket-rows>
      <CrazyhousePocketRow {...props} position="top" />
      <CrazyhousePocketRow {...props} position="bottom" />
    </div>
  );
}
