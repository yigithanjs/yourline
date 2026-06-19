import { Suspense } from "react";
import { SignUpSuccessCard } from "@/components/auth/sign-up-success-card";

export default function Page() {
  return (
    <div className="relative min-h-svh overflow-hidden bg-[#07090d]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_12%,rgba(16,185,129,0.18),transparent_34%)]" />
      <div className="relative flex min-h-svh w-full items-center justify-center p-6 md:p-10">
        <Suspense fallback={<div className="h-[300px] w-full max-w-md rounded-2xl border border-white/10 bg-[#121212]/70" />}>
          <SignUpSuccessCard />
        </Suspense>
      </div>
    </div>
  );
}
