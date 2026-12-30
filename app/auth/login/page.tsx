import { LoginForm } from "@/components/login-form";
import { Suspense } from "react";

export default function Page() {
  return (
    <Suspense fallback={<div role="status">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
