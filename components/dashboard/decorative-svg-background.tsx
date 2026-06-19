"use client";

const backgroundPieces = [
  {
    src: "/backgrounds/ui-bg-1.svg",
    className: "left-[2%] top-20 h-40 w-52 opacity-[0.3] sm:h-52 sm:w-72",
  },
  {
    src: "/backgrounds/star-cluster.svg",
    className: "right-[3%] top-[31rem] h-40 w-52 opacity-[0.28] sm:h-52 sm:w-72",
  },
  {
    src: "/backgrounds/knight-doodle.svg",
    className: "left-[9%] top-[58rem] h-44 w-40 -rotate-6 opacity-[0.32] sm:h-60 sm:w-56",
  },
  {
    src: "/backgrounds/ui-bg-2.svg",
    className: "right-[8%] top-[84rem] h-44 w-44 opacity-[0.27] sm:h-60 sm:w-60",
  },
  {
    src: "/backgrounds/spiral-galaxy.svg",
    className: "left-[38%] top-[112rem] h-40 w-56 rotate-3 opacity-[0.3] sm:h-56 sm:w-72",
  },
  {
    src: "/backgrounds/ui-bg-3.svg",
    className: "left-[5%] top-[140rem] h-40 w-40 opacity-[0.31] sm:h-56 sm:w-56",
  },
  {
    src: "/backgrounds/rook-doodle.svg",
    className: "right-[6%] top-[168rem] h-44 w-40 rotate-6 opacity-[0.33] sm:h-64 sm:w-56",
  },
  {
    src: "/backgrounds/ui-bg-4.svg",
    className: "left-[14%] top-[198rem] h-40 w-60 opacity-[0.29] sm:h-56 sm:w-72",
  },
  {
    src: "/backgrounds/planet-ring.svg",
    className: "right-[10%] top-[228rem] h-40 w-56 -rotate-3 opacity-[0.28] sm:h-56 sm:w-72",
  },
  {
    src: "/backgrounds/ui-bg-5.svg",
    className: "left-[44%] top-[258rem] h-40 w-40 opacity-[0.34] sm:h-52 sm:w-52",
  },
] as const;

export function DecorativeSvgBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
    >
      {backgroundPieces.map((piece) => (
        <span
          key={piece.src}
          className={`absolute select-none bg-contain bg-center bg-no-repeat ${piece.className}`}
          style={{ backgroundImage: `url("${piece.src}")` }}
        />
      ))}
    </div>
  );
}
