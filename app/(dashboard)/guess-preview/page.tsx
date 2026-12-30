import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import { featuredGames as games } from "@/components/train/featured-games";
import Guess from "./guess";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ style?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { style } = await searchParams;
  return (
    <div className="flex min-h-screen bg-[#171513]">
      <Suspense>
        <Sidebar />
      </Suspense>
      <Guess
        games={games}
        initial={style === "sheet" || style === "seat" ? style : "portrait"}
      />
    </div>
  );
}
