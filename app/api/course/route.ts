import { published, readCourse } from "@/lib/course/server";
import { master, validate } from "@/lib/course/model";
import seed from "@/lib/course/philidor.json";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const id = params.get("id");
  const list = (catalog: Record<string, number>) => params.has("catalog") ? catalog : Object.keys(catalog);
  if (id && !master(id)) return new Response(null, { status: 404 });
  try {
    let revision = id === "philidor" ? 2 : 1;
    const result = id ? await readCourse(id, "live", value => {revision = value;}) : list(await published());
    return Response.json(result, {
      status: result ? 200 : 404,
      headers: { "Cache-Control": "no-store", "X-Lesson-Revision": String(revision) },
    });
  } catch {
    if (!id || id === "philidor")
      return Response.json(id ? validate(seed) : list({philidor: 2}), {headers: {"Cache-Control":"no-store",...(id ? {"X-Lesson-Revision":"2"} : {})}});
    return Response.json({ error: "Course unavailable" }, { status: 503 });
  }
}
