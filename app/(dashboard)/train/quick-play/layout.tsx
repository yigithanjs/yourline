import { DashboardLayout } from "@/components/dashboard-layout";

export default function QuickPlayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardLayout>
      {children}
    </DashboardLayout>
  );
}
