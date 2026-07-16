import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#070b10] text-white">
      <div className="mx-auto max-w-3xl px-6 py-12">
        <div className="rounded-[28px] border border-white/10 bg-[linear-gradient(145deg,rgba(42,29,18,0.92),rgba(9,18,24,0.98)_50%,rgba(9,10,14,0.98))] p-8 shadow-[0_22px_70px_rgba(0,0,0,0.3)]">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#dcb36d]">Legal</p>
          <h1 className="mt-3 text-3xl font-black">Privacy Policy</h1>
          <p className="mt-2 text-sm text-white/60">Last updated: July 16, 2026</p>

          <section className="mt-8 space-y-6 text-sm leading-7 text-white/85">
            <section>
              <h2 className="text-base font-semibold text-white">What We Collect</h2>
              <p className="mt-2">
                yourline may collect account information such as your email address, training
                progress, saved settings, selected lessons, a compact set of activation milestones,
                and basic traffic or reliability data. This helps the product work, sync progress,
                debug issues, and improve training quality without storing a row for every click.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Sessions and Service Providers</h2>
              <p className="mt-2">
                Necessary session cookies keep you signed in through Supabase. Vercel hosts the
                website and may provide aggregate traffic and reliability analytics. Google is
                involved only when you choose Google sign-in. Lichess receives requests when you
                connect an account or import public game data. We do not use advertising cookies.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Product Emails</h2>
              <p className="mt-2">
                Product-update emails are optional. Your choice and the consent-text version are
                stored with your account, and you can withdraw consent from Settings at any time.
                Authentication and essential account emails are separate from product marketing.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Browser-Stored Data</h2>
              <p className="mt-2">
                Some data is stored locally in your browser, including settings, recent training
                sets, engine cache data, and optional Maia-2 model assets if you choose to install
                Maia. Browser-stored Maia files are used locally for predictions and are not a paid
                purchase.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">How We Use Data</h2>
              <p className="mt-2">
                We use data to provide chess training features, save your progress, run analysis
                and review flows, prevent abuse, improve reliability, and understand which parts of
                the product need work.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Payments</h2>
              <p className="mt-2">
                yourline does not currently sell subscriptions or paid plans, so we do not collect
                payment card details through the product.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Export and Deletion</h2>
              <p className="mt-2">
                Signed-in users can export synced cloud data or permanently delete their account
                from Settings. You can also request help at{" "}
                <a
                  href="mailto:support@yourline.app"
                  className="underline underline-offset-2 hover:text-white"
                >
                  support@yourline.app
                </a>
                . Account deletion removes the authentication account and cloud records linked to
                it. Data stored only in your browser can be cleared from the Yourline Data settings
                or your browser settings.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Policy Updates</h2>
              <p className="mt-2">
                We may update this Privacy Policy as yourline changes. Continued use of the product
                after an update means you accept the updated policy.
              </p>
            </section>
          </section>

          <div className="mt-10">
            <Link href="/" className="text-sm underline underline-offset-2 hover:text-white/80">
              Back to home
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
