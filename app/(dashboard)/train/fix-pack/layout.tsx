import { DashboardLayout } from "@/components/dashboard-layout";

export default function FixPackLayout({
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
