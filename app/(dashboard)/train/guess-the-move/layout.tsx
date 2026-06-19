import { DashboardLayout } from "@/components/dashboard-layout";

export default function TraditionalGuessTheMoveLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
