import Link from "next/link";

type HomeHeaderProps = {
  showLoggedOutNotice: boolean;
};

export function HomeHeader({ showLoggedOutNotice }: HomeHeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[rgba(6,10,14,0.9)] backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center">
            <div>
              <div className="text-lg font-semibold tracking-[0.04em] text-white">yourline</div>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/58 lg:flex">
            <a href="#proof" className="transition hover:text-white">
              Proof
            </a>
            <a href="#method" className="transition hover:text-white">
              Method
            </a>
            <a href="#path" className="transition hover:text-white">
              Path
            </a>
            <a href="#review-lab" className="transition hover:text-white">
              Review Lab
            </a>
            <a href="#pricing" className="transition hover:text-white">
              Pricing
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/auth/login?next=%2Fdashboard"
              className="inline-flex rounded-full border border-white/15 px-3 py-2 text-xs text-white/85 transition hover:bg-white/8 sm:px-4 sm:text-sm"
            >
              Log in
            </Link>
            <Link
              href="/dashboard"
              className="max-[375px]:hidden rounded-full border border-[#dcb36d]/35 bg-[rgba(220,179,109,0.12)] px-3 py-2 text-xs font-semibold text-[#f6e2ba] transition hover:bg-[rgba(220,179,109,0.2)] sm:px-4 sm:text-sm"
            >
              Try 5 positions
            </Link>
          </div>
        </div>
      </header>

      {showLoggedOutNotice ? (
        <div className="mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#dcb36d]/20 bg-[rgba(220,179,109,0.08)] px-4 py-3 text-sm text-[#f0ddb9]">
            You are logged out.
          </div>
        </div>
      ) : null}
    </>
  );
}
