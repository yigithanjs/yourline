import { Atom, Crown, PackageOpen } from "lucide-react";

export function RatingSparringVariantSelector({
  active,
}: {
  active: "standard" | "atomic" | "crazyhouse";
}) {
  return (
    <nav
      aria-label="Rating Sparring variant"
      className="inline-flex h-11 items-center rounded-lg border border-white/10 bg-[#10171a] p-1"
    >
      <a
        href="/train/rating-sparring"
        aria-current={active === "standard" ? "page" : undefined}
        className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-bold transition ${
          active === "standard"
            ? "bg-white/10 text-white"
            : "text-white/45 hover:bg-white/[0.05] hover:text-white/80"
        }`}
      >
        <Crown size={15} />
        Standard
      </a>
      <a
        href="/train/rating-sparring/atomic"
        aria-current={active === "atomic" ? "page" : undefined}
        className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-bold transition ${
          active === "atomic"
            ? "bg-emerald-500 text-white"
            : "text-white/45 hover:bg-white/[0.05] hover:text-white/80"
        }`}
      >
        <Atom size={15} />
        Atomic
      </a>
      <a
        href="/train/rating-sparring/crazyhouse"
        aria-current={active === "crazyhouse" ? "page" : undefined}
        className={`inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-bold transition ${
          active === "crazyhouse"
            ? "bg-amber-400 text-black"
            : "text-white/45 hover:bg-white/[0.05] hover:text-white/80"
        }`}
      >
        <PackageOpen size={15} />
        Crazyhouse
      </a>
    </nav>
  );
}
