import { DashboardLayoutWithQuests } from "@/components/dashboard-layout-with-quests";

export default function DashboardPageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardLayoutWithQuests>
      {children}
    </DashboardLayoutWithQuests>
  );
}
