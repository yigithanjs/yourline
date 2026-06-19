import { DashboardLayout } from "@/components/dashboard-layout";

export default function LessonLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardLayout>{children}</DashboardLayout>;
}
