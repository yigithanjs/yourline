import Link from "next/link";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { ArrowDown, ShieldCheck, Swords, Telescope } from "lucide-react";
import { HomeHeader } from "@/components/marketing/home-header";
import { MasteryPathPreviewSection } from "@/components/marketing/mastery-path-preview-section";
import { PricingGrid } from "@/components/marketing/pricing-grid";
import { ReviewLabBand } from "@/components/marketing/review-lab-band";
import { ScreenshotFrame } from "@/components/marketing/screenshot-frame";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-marketing-display",
  weight: ["600", "700"],
});

const bodyFont = Manrope({
  subsets: ["latin"],
  variable: "--font-marketing-body",
  weight: ["400", "500", "600", "700", "800"],
});

type HomePageProps = {
  showLoggedOutNotice: boolean;
};

export function HomePage({ showLoggedOutNotice }: HomePageProps) {
  return (
    <main
      className={`${displayFont.variable} ${bodyFont.variable} marketing-shell relative isolate min-h-screen overflow-x-hidden bg-[#070b10] text-white`}
    >
      <div className="pointer-events-none absolute inset-0 -z-20 bg-[radial-gradient(circle_at_top,rgba(16,66,58,0.2),transparent_26%),radial-gradient(circle_at_82%_14%,rgba(188,129,63,0.18),transparent_24%),radial-gradient(circle_at_22%_88%,rgba(83,114,148,0.2),transparent_28%)]" />
      <div className="marketing-noise pointer-events-none absolute inset-0 -z-10 opacity-55" />

      <HomeHeader showLoggedOutNotice={showLoggedOutNotice} />

      <section className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pb-20 pt-14 sm:px-6 lg:px-8 lg:pb-28 lg:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16">
          <div className="max-w-[38rem]">
            <h1 className="max-w-[12ch] font-[family:var(--font-marketing-display)] text-5xl font-black leading-[0.92] text-[#f7f1e4] sm:text-6xl lg:text-[4.8rem]">
              Turn any chess game into a mini Guess the Move lesson.
            </h1>
            <p className="mt-6 max-w-xl font-[family:var(--font-marketing-body)] text-base leading-8 text-white/72 sm:text-lg">
              Follow the Mastery Path, find your weaknesses, get better!
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/auth/sign-up?next=%2Fdashboard"
                className="inline-flex items-center justify-center rounded-full border border-white/14 bg-white/[0.05] px-6 py-3 text-sm font-semibold text-white/90 transition hover:bg-white/[0.09]"
              >
                Start free
              </Link>
              <a
                href="#method"
                className="inline-flex items-center justify-center px-2 py-3 text-sm font-semibold text-white/64 underline-offset-4 transition hover:text-white hover:underline"
              >
                See the method
              </a>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -left-6 top-8 hidden h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(220,179,109,0.18),transparent_70%)] blur-2xl lg:block" />
            <div className="absolute -right-4 bottom-12 hidden h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(91,124,155,0.16),transparent_70%)] blur-2xl lg:block" />

            <ScreenshotFrame
              src="/landing/editorial-hero-legendary-tournaments.png"
              alt="Legendary Tournaments mastery path view"
              width={816}
              height={933}
              eyebrow="Legendary Tournaments"
              caption="Current mastery path screenshot from the live product."
              priority
              className="marketing-float mx-auto max-w-[28rem]"
              showDetails={false}
              sizes="(max-width: 1024px) 28rem, 28rem"
            />
          </div>
        </div>
      </section>

      <section id="proof" className="mx-auto w-full max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8 lg:py-20">
        <a
          href="#method"
          className="group inline-flex flex-col items-center gap-4 px-4 py-4 transition"
        >
          <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#dcb36d]">
            Need to see the loop?
          </span>
          <span className="font-[family:var(--font-marketing-display)] text-4xl font-black leading-[0.92] text-white sm:text-5xl lg:text-[4.15rem] xl:whitespace-nowrap xl:text-[4.5rem]">
            Here is how it actually works.
          </span>
          <span className="marketing-arrow-bob inline-flex h-12 w-12 items-center justify-center text-white/78 transition group-hover:text-white">
            <ArrowDown className="h-5 w-5" />
          </span>
        </a>
      </section>

      <section id="method" className="relative bottom-[100px] mx-auto w-full max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-24">

        <div className="mt-16 space-y-24 lg:space-y-28">
          <div className="grid items-center gap-8 lg:grid-cols-[0.86fr_1.14fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-white/66">
                <Telescope className="h-3.5 w-3.5 text-[#dcb36d]" />
                Step 1 
              </div>
              <h3 className="mt-5 font-[family:var(--font-marketing-display)] text-4xl text-white">
                Play the position yourself.
              </h3>
              <p className="mt-4 font-[family:var(--font-marketing-body)] text-base leading-8 text-white/74">
                You get a real position from a real game. You need to continue the game for 4 moves. <br /> if you don&apos;t play the exact move played in the original game, Stockfish responds as your opponent. <br /> if you play the exact move, the game will continue from original game&apos;s continuation.
              </p>
            </div>
            <ScreenshotFrame
              src="/landing/editorial-step-summary-mobile.png"
              alt="Blind phase position before reveal"
              width={415}
              height={832}
              eyebrow="Blind phase"
              caption="No reveal yet. You have to choose the line yourself."
              className="mx-auto w-full max-w-[21rem] lg:max-w-[19rem]"
              showDetails={false}
              sizes="(max-width: 640px) calc(100vw - 2rem), 19rem"
            />
          </div>

          <div className="grid items-center gap-8 lg:grid-cols-[1.08fr_0.92fr]">
            <ScreenshotFrame
              src="/landing/editorial-step-blind-mobile.png"
              alt="Summary comparison showing user and master accuracy"
              width={416}
              height={782}
              eyebrow="Phase 1 summary"
              caption="Your score and the master reference are related, but they measure different things."
              className="order-2 mx-auto w-full max-w-[21rem] lg:order-1 lg:max-w-[19rem]"
              showDetails={false}
              sizes="(max-width: 640px) calc(100vw - 2rem), 19rem"
            />
            <div className="order-1 lg:order-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-white/66">
                <ShieldCheck className="h-3.5 w-3.5 text-[#b7cf8b]" />
                Step 2
              </div>
              <h3 className="mt-5 font-[family:var(--font-marketing-display)] text-4xl text-white">
                Compare your accuracy to player in the original game
              </h3>
              <p className="mt-4 font-[family:var(--font-marketing-body)] text-base leading-8 text-white/74">
                yourline checks your line and compares it with the game continuation.
                You learn whether your idea worked, not just whether you guessed the
                same move.
              </p>
            </div>
          </div>

          <div className="grid items-center gap-8 lg:grid-cols-[0.86fr_1.14fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-white/66">
                <Swords className="h-3.5 w-3.5 text-[#9bc4d8]" />
                Step 3
              </div>
              <h3 className="mt-5 font-[family:var(--font-marketing-display)] text-4xl text-white">
                Finally, review the original line and the engine.
              </h3>
              <p className="mt-4 font-[family:var(--font-marketing-body)] text-base leading-8 text-white/74">
                See what was played in the game, check the engine&apos;s view, and turn the
                mistake into something you can spot next time.
              </p>
            </div>
            <ScreenshotFrame
              src="/landing/editorial-step-reveal-mobile.png"
              alt="Reveal screen with analysis on"
              width={415}
              height={845}
              eyebrow="Reveal + analysis"
              caption="Master line for historical truth. Engine panel for tactical truth."
              className="mx-auto w-full max-w-[21rem] lg:max-w-[19rem]"
              showDetails={false}
              sizes="(max-width: 640px) calc(100vw - 2rem), 19rem"
            />
          </div>
        </div>
      </section>

      <MasteryPathPreviewSection />

      <ReviewLabBand />

      <section id="pricing" className="mx-auto w-full max-w-7xl px-4 pb-24 pt-20 sm:px-6 lg:px-8 lg:pb-28 lg:pt-24">
        <div className="max-w-2xl">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#dcb36d]">Pricing</p>
          <h2 className="mt-4 font-[family:var(--font-marketing-display)] text-4xl text-white sm:text-5xl">
            Start with proof. Upgrade when the method earns it.
          </h2>
        </div>

        <PricingGrid freeCtaHref="/dashboard" signUpHref="/auth/sign-up?next=%2Fdashboard" />

        <div className="mt-14 flex flex-col items-start gap-4 rounded-[28px] border border-[#dcb36d]/18 bg-[rgba(220,179,109,0.06)] px-6 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#dcb36d]">Ready to feel it yourself?</p>
            <p className="mt-2 text-sm leading-7 text-white/74">
              Start with the fixed 5-position public set. No account needed.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center rounded-full border border-[#dcb36d]/30 bg-[rgba(220,179,109,0.12)] px-5 py-3 text-sm font-semibold text-[#f4dfb7] transition hover:bg-[rgba(220,179,109,0.2)]"
            >
              Try 5 positions
            </Link>
            <Link
              href="/auth/sign-up?next=%2Fdashboard"
              className="inline-flex items-center justify-center rounded-full border border-white/14 px-5 py-3 text-sm font-semibold text-white/86 transition hover:bg-white/[0.06]"
            >
              Create account
            </Link>
          </div>
        </div>

        <footer className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs uppercase tracking-[0.12em] text-white/46">
          <Link href="/privacy" className="transition hover:text-white/82">
            Privacy
          </Link>
          <Link href="/terms" className="transition hover:text-white/82">
            Terms
          </Link>
        </footer>
      </section>
    </main>
  );
}
