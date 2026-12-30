import "server-only";
import { createPrivateDataClient } from "@/lib/supabase/private-data";

type Variant = "standard" | "atomic" | "crazyhouse";
const pools = new Map<string, { users: string[]; expires: number }>();

export async function sparringPool(variant: Variant, bucket: number, fallback: () => string[]) {
  const key = variant + ":" + bucket;
  const cached = pools.get(key);
  if (cached && cached.expires > Date.now()) return cached.users;

  try {
    const db = createPrivateDataClient();
    const query = () => db.from("rating_sparring_pools").select("username");
    let result = await query().eq("variant", variant).eq("bucket", bucket);
    // Only deployments predating the variant column have an unfiltered Standard pool.
    if (variant === "standard" && result.error?.code === "42703" &&
        /\bvariant\b/i.test(result.error.message)) {
      result = await query().eq("bucket", bucket);
    }
    if (result.error) throw result.error;
    const users = (result.data ?? [])
      .map(row => typeof row.username === "string" ? row.username.trim() : "")
      .filter(Boolean);
    if (!users.length) return fallback();
    pools.set(key, { users, expires: Date.now() + 300_000 });
    return users;
  } catch (error) {
    const users = cached?.users ?? fallback();
    if (users.length) return users;
    throw error;
  }
}
