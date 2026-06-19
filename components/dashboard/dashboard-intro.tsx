export function DashboardIntro() {
  return (
    <section className="relative overflow-hidden rounded-[30px] border border-white/10 bg-[linear-gradient(145deg,rgba(26,17,11,0.9),rgba(8,20,24,0.96)_55%,rgba(8,10,14,0.98))] px-6 py-7 shadow-[0_20px_70px_rgba(0,0,0,0.28)] sm:px-8">
      <div className="pointer-events-none absolute -right-10 top-0 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(220,179,109,0.16),transparent_68%)] blur-2xl" />
      <div className="pointer-events-none absolute left-0 top-0 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(114,160,170,0.16),transparent_72%)] blur-2xl" />

      <div className="relative max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#dcb36d]">
          Mastery Path
        </p>
        <h1 className="mt-3 text-3xl font-black leading-tight text-white sm:text-4xl">
          Study decisive positions in sequence. Play first, compare second.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-white/74 sm:text-base">
          The path is meant to feel like chess history under pressure, not a pile of disconnected tests.
          Start the highlighted lesson, play your own line blind, then use summary and reveal to judge the plan.
        </p>
      </div>

      <div className="relative mt-6 grid gap-3 md:grid-cols-3">
        {[
          ["Play blind", "Commit to your line before any reveal or engine context appears."],
          ["Read the outcome", "Your score tracks your decisions. The master reference tracks the historical continuation."],
          ["Review with context", "Use reveal and analysis to understand why the line held up or collapsed."],
        ].map(([title, body]) => (
          <article key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-4">
            <h2 className="text-sm font-semibold text-white">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-white/66">{body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

