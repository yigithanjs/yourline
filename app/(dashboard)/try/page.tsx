import { redirect } from "next/navigation";

export default async function GuestTrialPage() {
  redirect("/dashboard");
}
