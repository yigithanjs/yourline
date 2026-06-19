export function RapidCalcDots({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const dotSizeClass = compact ? "h-1 w-1" : "h-1.5 w-1.5";
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`}>
      <span
        className={`${dotSizeClass} rounded-full bg-current motion-reduce:animate-none animate-pulse [animation-duration:360ms]`}
      />
      <span
        className={`${dotSizeClass} rounded-full bg-current motion-reduce:animate-none animate-pulse [animation-duration:360ms] [animation-delay:-120ms]`}
      />
      <span
        className={`${dotSizeClass} rounded-full bg-current motion-reduce:animate-none animate-pulse [animation-duration:360ms] [animation-delay:-240ms]`}
      />
    </span>
  );
}
