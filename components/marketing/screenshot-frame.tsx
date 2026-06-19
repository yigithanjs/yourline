import Image from "next/image";

type ScreenshotFrameProps = {
  src: string;
  alt: string;
  width: number;
  height: number;
  eyebrow: string;
  caption: string;
  priority?: boolean;
  className?: string;
  showDetails?: boolean;
  sizes?: string;
};

export function ScreenshotFrame({
  src,
  alt,
  width,
  height,
  eyebrow,
  caption,
  priority = false,
  className,
  showDetails = true,
  sizes = "(max-width: 640px) calc(100vw - 2rem), (max-width: 1024px) 21rem, 28rem",
}: ScreenshotFrameProps) {
  return (
    <figure
      className={[
        "marketing-frame relative overflow-hidden rounded-[28px] border border-white/12 bg-[rgba(7,12,16,0.92)] p-3 shadow-[0_24px_80px_rgba(0,0,0,0.42)]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="pointer-events-none absolute inset-x-6 top-0 h-24 bg-[radial-gradient(circle_at_top,rgba(237,190,123,0.28),transparent_72%)]" />
      <div className="relative overflow-hidden rounded-[20px] border border-white/10 bg-[#0d1218]">
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          {...(priority ? { priority: true } : { loading: "lazy" as const })}
          decoding="async"
          className="h-auto w-full"
          sizes={sizes}
        />
      </div>
      {showDetails ? (
        <figcaption className="relative mt-3 flex items-start justify-between gap-3 px-1">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#dcb36d]">
              {eyebrow}
            </p>
            <p className="mt-1 text-sm text-white/74">{caption}</p>
          </div>
          <span className="mt-1 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-xs text-white/65">
            ?
          </span>
        </figcaption>
      ) : null}
    </figure>
  );
}
