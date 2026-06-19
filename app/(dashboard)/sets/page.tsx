import { redirect } from "next/navigation";

export const metadata = {
  title: "Mastery Path",
};

export default function SetsPage() {
  redirect("/dashboard");
}
