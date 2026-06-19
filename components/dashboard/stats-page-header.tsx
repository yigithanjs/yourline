"use client";

import { useUiLocale } from "@/components/ui-locale-provider";
import type { UiLocale } from "@/lib/ui-locale";

const STATS_HEADER_COPY: Record<UiLocale, { title: string; subtitle: string }> = {
  en: {
    title: "Review Lab",
    subtitle: "See what went wrong. Practice those positions again until they stick.",
  },
  tr: {
    title: "Review Lab",
    subtitle: "See what went wrong. Practice those positions again until they stick.",
  },
  fr: {
    title: "Review Lab",
    subtitle: "See what went wrong. Practice those positions again until they stick.",
  },
  hi: {
    title: "Review Lab",
    subtitle: "See what went wrong. Practice those positions again until they stick.",
  },
};

export function StatsPageHeader() {
  const { locale } = useUiLocale();
  const copy = STATS_HEADER_COPY[locale] ?? STATS_HEADER_COPY.en;

  return (
    <header className="relative mb-8 overflow-hidden rounded-[2rem] border-2 border-sky-300/35 bg-[radial-gradient(circle_at_10%_10%,rgba(255,234,96,0.95),transparent_15%),radial-gradient(circle_at_88%_16%,rgba(74,222,128,0.76),transparent_20%),radial-gradient(circle_at_70%_88%,rgba(251,146,60,0.7),transparent_24%),linear-gradient(135deg,#38bdf8_0%,#2563eb_48%,#1d4ed8_100%)] p-5 shadow-[0_24px_80px_rgba(37,99,235,0.24)] sm:p-7">
      <div className="pointer-events-none absolute -left-8 top-14 h-24 w-24 rounded-full bg-white/20 blur-sm" />
      <div className="pointer-events-none absolute bottom-5 right-40 h-10 w-10 rotate-12 rounded-xl bg-lime-300/80 shadow-lg" />
      <div className="pointer-events-none absolute right-10 top-5 h-20 w-20 rounded-[1.4rem] bg-yellow-300/80 rotate-12 shadow-xl" />
      <div className="pointer-events-none absolute right-24 bottom-0 h-16 w-16 rounded-full bg-orange-300/80 shadow-xl" />
      <div className="relative z-10">
        <div className="inline-flex items-center rounded-full border-2 border-white/55 bg-white/90 px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-blue-950 shadow-[0_5px_0_rgba(30,64,175,0.22)]">
          Fix your misses
        </div>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-white drop-shadow-[0_3px_0_rgba(30,64,175,0.55)] sm:text-4xl">
          {copy.title}
        </h1>
        <p className="mt-3 max-w-xl text-base font-bold leading-6 text-blue-950/85">
          {copy.subtitle}
        </p>
      </div>
    </header>
  );
}
