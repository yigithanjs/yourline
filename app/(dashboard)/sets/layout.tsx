import { DashboardLayout } from "@/components/dashboard-layout";

export default function SetsLayout({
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
