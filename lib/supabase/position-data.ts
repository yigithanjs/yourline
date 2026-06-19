import "server-only";

import { createPrivateDataClient } from "@/lib/supabase/private-data";

export async function createPositionDataClient() {
  return createPrivateDataClient();
}
