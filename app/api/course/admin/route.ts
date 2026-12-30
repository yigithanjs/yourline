import { isSameOriginMutation } from "@/lib/server/request-security";
import { z } from "zod";
import { createPrivateDataClient } from "@/lib/supabase/private-data";
import { role, readCourse, save, store } from "@/lib/course/server";
import { master, validate } from "@/lib/course/model";

const fail = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function GET(req: Request) {
  const access = await role();
  if (!access) return fail("Staff access required", 403);
  const args = new URL(req.url).searchParams;
  if (args.has("role")) return Response.json({ access });
  if (args.has("users")) {
    if (access !== "owner") return fail("Owner only", 403);
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(10000)
      .safeParse(args.get("users"));
    if (!page.success) return fail("Invalid page");
    const { data, error } =
      await createPrivateDataClient().auth.admin.listUsers({
        page: page.data,
        perPage: 30,
      });
    if (error) return fail("Unable to load users", 503);
    return Response.json({
      users: data.users.map((u) => ({
        id: u.id,
        email: u.email,
        confirmed: !!u.email_confirmed_at,
        owner: u.id === process.env.COURSE_ADMIN_ID,
        editor: u.app_metadata.course_editor === true,
        last: u.last_sign_in_at,
      })),
      next: !!data.nextPage,
    });
  }
  const id = args.get("id");
  if (!id || !master(id)) return fail("Unknown master");
  try {
    return Response.json({
      draft: await readCourse(id, "draft"),
      live: await readCourse(id),
      previous: await readCourse(id, "previous"),
    });
  } catch {
    return fail("Course storage unavailable. Local changes are safe.", 503);
  }
}
export async function POST(req: Request) {
  if (!isSameOriginMutation(req) || req.headers.get("origin") !== new URL(req.url).origin)
    return fail("Origin mismatch", 403);
  const access = await role();
  if (!access) return fail("Staff access required", 403);
  if (req.headers.get("content-type") === "audio/mpeg") {
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (
      bytes.length > 4194304 ||
      bytes.length < 100 ||
      !(
        String.fromCharCode(...bytes.slice(0, 3)) === "ID3" ||
        (bytes[0] === 255 && (bytes[1] & 224) === 224)
      )
    )
      return fail("Choose an MP3 under 4 MB");
    const id = crypto.randomUUID();
    const { error } = await store().upload("voice/" + id + ".mp3", bytes, {
      contentType: "audio/mpeg",
    });
    return error
      ? fail("Upload failed", 503)
      : Response.json({ audio: "/api/course/audio/" + id });
  }
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail("JSON required");
  const text = await req.text();
  if (text.length > 1200000) return fail("Lesson too large");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return fail("Invalid JSON");
  }
  if (!body || typeof body !== "object") return fail("Invalid request");
  if (body.action !== "draft" && access !== "owner")
    return fail("Owner only", 403);
  if (body.action === "editor") {
    if (
      !z.uuid().safeParse(body.id).success ||
      body.id === process.env.COURSE_ADMIN_ID ||
      typeof body.enable !== "boolean"
    )
      return fail("Invalid account");
    const { error } = await createPrivateDataClient().auth.admin.updateUserById(
      body.id,
      { app_metadata: { course_editor: body.enable } },
    );
    return error
      ? fail("Role update failed", 503)
      : Response.json({ ok: true });
  }
  if (!["publish", "draft", "withdraw"].includes(body.action))
    return fail("Unknown action");
  let lesson;
  try {
    lesson = validate(body.lesson);
  } catch (e) {
    return fail((e as Error).message);
  }
  if (JSON.stringify(lesson).length > 500000) return fail("Lesson too large");
  const id = lesson.id;
  try {
    if (body.action === "draft") await save("draft/" + id + ".json", lesson);
    else {
      const current = await readCourse(id);
      if (
        JSON.stringify(current) !==
        JSON.stringify(body.base == null ? body.base : validate(body.base))
      )
        return fail(
          "The published lesson changed. Reload before publishing.",
          409,
        );
      if (current) await save("previous/" + id + ".json", current);
      if (body.action === "publish") await save("live/" + id + ".json", lesson);
      else {
        const { error } = await store().remove(["live/" + id + ".json"]);
        if (error) throw Error();
      }
    }
    return Response.json({ ok: true });
  } catch {
    return fail("Could not update course storage.", 503);
  }
}
