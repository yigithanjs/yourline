import { redirect } from "next/navigation";

export const metadata = {
  title: "Review Lab",
};

export default function StatsPage() {
  redirect("/review-lab");
}
