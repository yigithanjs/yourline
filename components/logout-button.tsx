"use client";

import { signOut } from "@/lib/auth/browser-client";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { clearLocalAccountData } from "@/lib/local-account-storage";

export function LogoutButton() {
  const router = useRouter();

  const logout = async () => {
    clearLocalAccountData();
    await signOut();
    router.push("/?logged_out=1");
    router.refresh();
  };

  return <Button onClick={logout}>Logout</Button>;
}
