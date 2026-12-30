import { notFound } from "next/navigation";
import { Studio } from "@/components/course/studio";
export default function Workshop() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <Studio access="local" />;
}
