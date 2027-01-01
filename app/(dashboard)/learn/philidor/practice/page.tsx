"use client";

import { Suspense } from "react";
import { Practice } from "@/components/course/practice";

export default function Page() {
  return <Suspense fallback={null}><Practice /></Suspense>;
}
