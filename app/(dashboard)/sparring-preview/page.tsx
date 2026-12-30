import { readFile } from "node:fs/promises";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import Sparring from "./sparring";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ style?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { style } = await searchParams;
  const pgn = await readFile(
    process.cwd() + "/tests/fixtures/rating-sparring-standard.pgn",
    "utf8",
  );
  return (
    <div className="flex min-h-screen bg-[#171513]">
      <Suspense>
        <Sidebar />
      </Suspense>
      <Sparring
        sample={pgn}
        initial={style === "dial" || style === "board" ? style : "match"}
      />
    </div>
  );
}
