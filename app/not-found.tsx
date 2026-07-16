import { ArrowLeft, SearchX } from "lucide-react";
import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-[#080808] px-5 py-12 text-white">
      <section className="w-full max-w-lg border-l border-white/15 pl-6 sm:pl-8">
        <SearchX className="h-8 w-8 text-emerald-300" aria-hidden="true" />
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200/70">
          Error 404
        </p>
        <h1 className="mt-2 text-3xl font-bold">This line ends here</h1>
        <p className="mt-3 max-w-md text-sm leading-6 text-white/60">
          The page may have moved, or the address may be incomplete. Return to the
          Mastery Path and continue from a known position.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-md bg-emerald-400 px-4 text-sm font-semibold text-black hover:bg-emerald-300"
        >
          <ArrowLeft size={16} />
          Back to Mastery Path
        </Link>
      </section>
    </main>
  );
}
