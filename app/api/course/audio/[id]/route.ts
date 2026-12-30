import { store } from "@/lib/course/server";
import { z } from "zod";
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success)
    return new Response(null, { status: 404 });
  const { data, error } = await store().download("voice/" + id + ".mp3");
  if (error || !data) return new Response(null, { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
