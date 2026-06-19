import Link from "next/link";
import { ArrowRight, FlaskConical } from "lucide-react";

export function ReviewLabBand() {
  return (
    <section id="review-lab" className="mx-auto w-full max-w-3xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">
      <div className="overflow-hidden rounded-[36px] border border-white/10 bg-[linear-gradient(135deg,rgba(16,21,29,0.98),rgba(11,19,24,0.96)_52%,rgba(19,34,31,0.92)_100%)] p-6 shadow-[0_22px_90px_rgba(0,0,0,0.34)] sm:p-8 lg:p-10">
        <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#9bc4d8]/24 bg-[rgba(155,196,216,0.08)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#d9edf6]">
              <FlaskConical className="h-3.5 w-3.5" />
              Review Lab
            </div>
            <p className="mt-5 max-w-lg text-xl font-semibold leading-8 text-white sm:text-2xl">
              Missing once is normal. Missing the same thing again is fixable.
            </p>
            <p className="mt-5 max-w-lg text-lg font-medium leading-8 text-white/78">
              Review Lab remembers the positions that hurt you, then brings them back until the pattern becomes easier to see.
            </p>
            <Link
              href="/auth/sign-up?next=%2Fdashboard"
              className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-[#d9edf6] transition hover:text-white"
            >
              See what that feels like
              <ArrowRight className="h-4 w-4" />
            </Link>
        </div>
      </div>
    </section>
  );
}
