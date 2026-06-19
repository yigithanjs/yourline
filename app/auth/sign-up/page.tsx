import { SignUpForm } from "@/components/sign-up-form";
import { Suspense } from "react";

export default function Page() {
  return (
    <div className="relative min-h-svh overflow-hidden bg-[#07090d]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(249,115,22,0.2),transparent_38%),radial-gradient(circle_at_82%_12%,rgba(16,185,129,0.16),transparent_34%)]" />
      <div className="relative mx-auto flex min-h-svh w-full max-w-6xl flex-col items-center justify-center gap-10 px-6 py-10 md:px-10 lg:flex-row lg:gap-16">
        <div className="max-w-xl text-center lg:text-left">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-300/80">
            Start Your Journey
          </p>
          <h1 className="mt-3 text-4xl font-black leading-tight text-white sm:text-5xl">
            Learn chess history and decision-making through guided master lines.
          </h1>
          <p className="mt-4 text-base text-white/75 sm:text-lg">
            Build your streak, review weak positions, and unlock your path with every session.
          </p>
        </div>
        <div className="w-full max-w-md">
          <Suspense fallback={<div className="h-[540px] rounded-2xl border border-white/10 bg-[#121212]/70" />}>
            <SignUpForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
