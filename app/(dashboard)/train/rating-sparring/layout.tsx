import { TrainingAccount } from "@/components/train/training-account";
import { DashboardLayout } from "@/components/dashboard-layout";

export default function RatingSparringTrainingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardLayout><TrainingAccount>{children}</TrainingAccount></DashboardLayout>;
}
