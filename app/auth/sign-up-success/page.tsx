import { Suspense } from "react";
import { SignUpSuccessCard } from "@/components/auth/sign-up-success-card";

export default function Page() {
  return (
    <Suspense fallback={<div role="status">Loading…</div>}>
      <SignUpSuccessCard />
    </Suspense>
  );
}
