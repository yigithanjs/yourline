import { z } from "zod";
import { master } from "@/lib/course/model";
import { isSameOriginMutation, readJsonBody } from "@/lib/server/request-security";
import { createClient } from "@/lib/supabase/server";

const input = z.object({
  lesson: z.string().refine(id => !!master(id)),
  revision: z.number().int().positive(),
  reached: z.number().int().positive(),
  total: z.number().int().min(1).max(100),
}).strict().refine(row => row.reached <= row.total);

async function handle(req: Request) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  // Do not attribute a delayed save to a new login on the same browser.
  if (!user || req.headers.get("x-course-owner") !== user.id)
    return new Response(null, { status: 403 });
  if (req.method === "POST") {
    const body = await readJsonBody(req, 1024);
    if (!body.ok) return new Response(null, { status: body.status });
    const row = input.safeParse(body.value);
    if (!row.success) return new Response(null, { status: 400 });
    const { error } = await db.from("course_progress").upsert({ user_id: user.id, ...row.data });
    return new Response(null, { status: error ? 503 : 204 });
  }
  const { data, error } = await db.from("course_progress")
    .select("lesson,revision,reached,total").eq("user_id", user.id);
  if (error) return new Response(null, { status: 503 });
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
export const GET = handle;
export function POST(req: Request) {
  if (!isSameOriginMutation(req)) return new Response(null, { status: 403 });
  return handle(req);
}
