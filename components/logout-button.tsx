"use client";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { clearLocalAccountData } from "@/lib/local-account-storage";

export function LogoutButton() {
  const router = useRouter();

  const logout = async () => {
    const supabase = createClient();
    clearLocalAccountData();
    await supabase.auth.signOut();
    router.push("/?logged_out=1");
    router.refresh();
  };

  return <Button onClick={logout}>Logout</Button>;
}
