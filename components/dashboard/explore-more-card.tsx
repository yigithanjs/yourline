import Link from "next/link";
import { Flame } from "lucide-react";

type ExploreMoreCardProps = {
  label: string;
  title: string;
  description: string;
  href: string;
  cta: string;
  tone?: "amber" | "sky";
};

const toneStyles: Record<NonNullable<ExploreMoreCardProps["tone"]>, string> = {
  amber:
    "border-amber-500/25 bg-[linear-gradient(145deg,rgba(255,140,32,0.18),rgba(34,20,8,0.9)_45%,rgba(18,18,18,0.95)_100%)]",
  sky:
    "border-sky-500/25 bg-[linear-gradient(145deg,rgba(56,189,248,0.16),rgba(18,30,38,0.9)_45%,rgba(18,18,18,0.95)_100%)]",
};

const ctaStyles: Record<NonNullable<ExploreMoreCardProps["tone"]>, string> = {
  amber: "border-amber-300/30 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25",
  sky: "border-sky-300/30 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25",
};

const labelStyles: Record<NonNullable<ExploreMoreCardProps["tone"]>, string> = {
  amber: "text-amber-300/85",
  sky: "text-sky-300/85",
};

export function ExploreMoreCard({
  label,
  title,
  description,
  href,
  cta,
  tone = "amber",
}: ExploreMoreCardProps) {
  return (
    <article
      className={`relative overflow-hidden rounded-2xl border p-6 animate-in fade-in duration-500 ${toneStyles[tone]}`}
    >
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.08),transparent_38%)]" />
      <div className="absolute -right-3 -bottom-4 pointer-events-none opacity-20">
        <Flame className="h-28 w-28" />
      </div>
      <div className="relative">
        <p className={`text-[11px] uppercase tracking-[0.2em] mb-3 ${labelStyles[tone]}`}>{label}</p>
        <h3 className="text-white text-xl font-semibold">{title}</h3>
        <p className="mt-3 text-sm text-white/75">{description}</p>
        <div className="mt-5">
          <Link
            href={href}
            className={`inline-flex items-center justify-center rounded-md border px-4 py-2 text-sm uppercase tracking-[0.08em] transition-colors ${ctaStyles[tone]}`}
          >
            {cta}
          </Link>
        </div>
      </div>
    </article>
  );
}
