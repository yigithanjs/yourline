import { DashboardLayout } from "@/components/dashboard-layout";

export default function YourGamesTrainingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
