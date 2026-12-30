import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <main className="club clubLegal"><div className="mx-auto max-w-3xl px-6 py-12">
        <Link className="clubHome" href="/dashboard">yourline</Link>
        <div className="mt-12">
          <h1 className="mt-3 text-3xl font-black">Terms of Service</h1>
          <p className="mt-2 text-sm text-white/60">Last updated: July 16, 2026</p>

          <section className="mt-8 space-y-6 text-sm leading-7 text-white/85">
            <section>
              <h2 className="text-base font-semibold text-white">Using yourline</h2>
              <p className="mt-2">
                yourline is a chess training website for personal learning, practice, and
                analysis. You may use it as long as you do not abuse the service, attempt
                unauthorized access, scrape private data, overload infrastructure, or interfere
                with other users.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Accounts and Progress</h2>
              <p className="mt-2">
                Some features can be used without an account. If you create an account, you are
                responsible for keeping your login secure. Training progress, attempts, settings,
                and related activity may be stored so the product can work across sessions.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Engine Analysis</h2>
              <p className="mt-2">
                Chess engines, Maia predictions, accuracy numbers, and variant scores are training
                aids. They can be incomplete, noisy, or wrong in some positions. Do not treat them
                as guaranteed chess truth.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Payments</h2>
              <p className="mt-2">
                yourline does not currently sell subscriptions or paid plans. Because there are no
                paid purchases in the product, there is no refund program for current users.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Changes and Availability</h2>
              <p className="mt-2">
                We may update, add, remove, or limit features as the project evolves. yourline is
                provided on an &quot;as is&quot; and &quot;as available&quot; basis, without a guarantee that the
                service will always be uninterrupted or error-free.
              </p>
            </section>

            <section>
              <h2 className="text-base font-semibold text-white">Contact</h2>
              <p className="mt-2">
                For support or legal requests, contact{" "}
                <a
                  href="mailto:support@yourline.app"
                  className="underline underline-offset-2 hover:text-white"
                >
                  support@yourline.app
                </a>
                .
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
