import { DashboardLayout } from "@/components/dashboard-layout";

export default function ReviewDueLayout({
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
