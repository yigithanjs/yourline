"use client";

import { ChevronDown, Lock } from "lucide-react";

type UnitCardProps = {
  accentColor: string;
  collapseLabel: string;
  comingSoon?: boolean;
  description: string;
  expanded: boolean;
  expandLabel: string;
  iconEmoji?: string;
  onToggle: () => void;
  passRequirementsLabel: string;
  progressLabel?: string;
  starRule?: string;
  statusLabel: string;
  storyRows: string[];
  subtitle: string;
  title: string;
  locked?: boolean;
};

export function UnitCard({
  accentColor,
  collapseLabel,
  comingSoon,
  description,
  expanded,
  expandLabel,
  iconEmoji,
  locked,
  onToggle,
  passRequirementsLabel,
  progressLabel,
  starRule,
  statusLabel,
  storyRows,
  subtitle,
  title,
}: UnitCardProps) {
  const icon = iconEmoji || "\u265F\uFE0F";
  const showLockIcon = Boolean(locked || comingSoon);
  const cardStyle = comingSoon
    ? {
        background:
          "linear-gradient(145deg, rgba(42,45,50,0.94), rgba(18,20,24,0.98))",
      }
    : {
        background: `linear-gradient(145deg, ${accentColor}, rgba(9,14,18,0.98))`,
        boxShadow: "0 18px 55px rgba(0, 0, 0, 0.24)",
      };

  return (
    <div
      className={`relative mx-auto w-full max-w-xl overflow-hidden rounded-[32px] border p-6 transition-opacity ${
        comingSoon
          ? "opacity-80 border-white/9"
          : locked
            ? "opacity-65 border-white/9"
            : "opacity-95 border-white/10"
      }`}
      style={cardStyle}
    >
      <div className="pointer-events-none absolute inset-x-6 top-0 h-24 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.12),transparent_74%)]" />
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <span className="text-white/62 text-[11px] font-bold uppercase tracking-[0.16em]">
            {subtitle}
          </span>
          <h4 className="text-white text-2xl font-bold mt-2 leading-tight">{title}</h4>
          <p className={`text-white/78 text-sm mt-3 leading-6 ${expanded ? "" : "line-clamp-2"}`}>
            {description}
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-[11px] uppercase tracking-[0.12em]">
            <span className="rounded-full border border-white/14 bg-black/20 px-3 py-1 text-white/86">
              {statusLabel}
            </span>
            {progressLabel ? (
              <span className="rounded-full border border-white/14 bg-white/[0.08] px-3 py-1 text-white/72">
                {progressLabel}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 flex-shrink-0">
          <div
            className={`h-20 w-20 rounded-[28px] flex items-center justify-center ${
              comingSoon ? "border border-white/8 bg-black/26" : "border border-white/10 bg-white/12"
            }`}
          >
            {showLockIcon ? (
              <Lock size={30} className="text-white/70" />
            ) : (
              <span className="text-white text-3xl">{icon}</span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/24 bg-black/18 text-white/90 hover:bg-black/28"
            aria-label={expanded ? collapseLabel : expandLabel}
            aria-expanded={expanded}
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>

      <div
        className={`grid transition-[grid-template-rows,opacity,margin-top] duration-300 ease-out ${
          expanded ? "mt-3 opacity-100" : "mt-0 opacity-0"
        }`}
        style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}
        aria-hidden={!expanded}
      >
        <div className="overflow-hidden">
          {storyRows.length > 0 || starRule ? (
            <div className="mt-4 rounded-xl border border-white/15 bg-black/15 p-4 space-y-4">
              {storyRows.map((paragraph, index) => (
                <p key={index} className="text-white/90 text-sm leading-relaxed">
                  {paragraph}
                </p>
              ))}
              {starRule ? (
                <div className="pt-3 mt-4 border-t border-white/10">
                  <p className="text-white/50 text-xs font-semibold uppercase tracking-wider mb-1">
                    {passRequirementsLabel}
                  </p>
                  <p className="text-white/80 text-sm">{starRule}</p>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
