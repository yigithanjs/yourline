import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { role } from "@/lib/course/server";
import { Studio } from "@/components/course/studio";
export default async function Admin() {
  const access = await role();
  if (!access) {
    const { data } = await (await createClient()).auth.getUser();
    if (!data.user) redirect("/auth/login?next=/admin");
    return (
      <div className="course grid place-items-center">
        <a href="/dashboard">Staff access required. Return to path</a>
      </div>
    );
  }
  return <Studio access={access} />;
}
