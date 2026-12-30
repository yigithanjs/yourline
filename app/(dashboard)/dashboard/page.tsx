import { Journey } from "@/components/dashboard/journey/journey";

export const metadata = {
  title: "Mastery Path",
  alternates: { canonical: "/dashboard" },
  description: "Explore chess history from Philidor to AlphaZero.",
};

export default function DashboardPage() {
  return <Journey />;
}
