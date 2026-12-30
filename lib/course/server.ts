import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createPrivateDataClient } from "@/lib/supabase/private-data";
import { master, validate, type Lesson } from "./model";
import seed from "./philidor.json";

export async function role() {
  const auth = await createClient();
  const {
    data: { user },
  } = await auth.auth.getUser();
  if (!user || !user.email_confirmed_at) return null;
  if (user.id === process.env.COURSE_ADMIN_ID) return "owner";
  return user.app_metadata.course_editor === true ? "editor" : null;
}
export const store = () =>
  createPrivateDataClient().storage.from("yourline-courses");
export async function readCourse(
  id: string,
  stage = "live",
  onRevision?: (value: number) => void,
): Promise<Lesson | null> {
  if (!master(id)) return null;
  const bucket = store();
  const { data: files, error: listError } = await bucket.list(stage, {
    search: id + ".json",
  });
  if (listError) throw Error("Course storage unavailable");
  const file = files?.find((f) => f.name === id + ".json");
  if (!file)
    return stage === "live" && id === "philidor" ? validate(seed) : null;
  onRevision?.(Date.parse(file.updated_at) || 2);
  const { data, error } = await bucket.download(stage + "/" + id + ".json");
  if (error) throw Error("Course storage unavailable");
  return validate(JSON.parse(await data!.text()));
}
export async function published() {
  const { data, error } = await store().list("live", { limit: 100 });
  if (error) throw Error("Course storage unavailable");
  const catalog: Record<string, number> = { philidor: 1 };
  for (const file of data ?? []) {
    const id = file.name.replace(/\.json$/, "");
    if (master(id)) catalog[id] = Date.parse(file.updated_at) || 2;
  }
  return catalog;
}
export async function save(path: string, lesson: Lesson) {
  const { error } = await store().upload(path, JSON.stringify(lesson), {
    contentType: "application/json",
    upsert: true,
    cacheControl: "0",
  });
  if (error) throw Error("Could not save course");
}
