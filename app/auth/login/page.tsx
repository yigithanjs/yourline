import { LoginForm } from "@/components/login-form";
import { Suspense } from "react";

export default function Page() {
  return (
    <div className="relative min-h-svh overflow-hidden bg-[#07090d]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_15%,rgba(16,185,129,0.2),transparent_40%),radial-gradient(circle_at_85%_10%,rgba(59,130,246,0.18),transparent_36%)]" />
      <div className="relative mx-auto flex min-h-svh w-full max-w-6xl flex-col items-center justify-center gap-10 px-6 py-10 md:px-10 lg:flex-row lg:gap-16">
        <div className="max-w-xl text-center lg:text-left">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-300/80">
            yourline Mastery Path
          </p>
          <h1 className="mt-3 text-4xl font-black leading-tight text-white sm:text-5xl">
            Train from real master games, one decision at a time.
          </h1>
          <p className="mt-4 text-base text-white/75 sm:text-lg">
            Continue your path, run cleanup sets, and keep progress synced across devices.
          </p>
        </div>
        <div className="w-full max-w-md">
          <Suspense fallback={<div className="h-[460px] rounded-2xl border border-white/10 bg-[#121212]/70" />}>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
