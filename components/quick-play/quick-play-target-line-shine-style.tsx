"use client";

const QUICK_PLAY_TARGET_LINE_SHINE_CSS = `
  .quickplay-target-line-shine {
    position: absolute;
    inset: -40%;
    background: linear-gradient(
      120deg,
      rgba(255, 255, 255, 0) 42%,
      rgba(255, 255, 255, 0.42) 50%,
      rgba(255, 255, 255, 0) 58%
    );
    transform: translate(-66%, -66%) rotate(18deg);
    opacity: 0;
    mix-blend-mode: screen;
    animation: quickplay-target-line-sweep 540ms ease-out forwards;
  }

  @keyframes quickplay-target-line-sweep {
    0% {
      transform: translate(-66%, -66%) rotate(18deg);
      opacity: 0;
    }

    18% {
      opacity: 1;
    }

    100% {
      transform: translate(66%, 66%) rotate(18deg);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .quickplay-target-line-shine {
      animation: none;
      opacity: 0;
    }
  }
`;

export function QuickPlayTargetLineShineStyle() {
  return (
    <style
      dangerouslySetInnerHTML={{
        __html: QUICK_PLAY_TARGET_LINE_SHINE_CSS,
      }}
    />
  );
}
