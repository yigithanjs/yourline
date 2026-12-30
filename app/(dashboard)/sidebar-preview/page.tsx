import { notFound } from "next/navigation";
import { resolveStyle } from "./styles";
import Preview from "./preview";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ style?: string }>;
}) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { style } = await searchParams;
  return <Preview initial={resolveStyle(style)} />;
}
