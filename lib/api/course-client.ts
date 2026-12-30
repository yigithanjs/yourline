import "client-only";
import { apiJson, apiJsonResponse, apiRequest } from "./client";
import type { Lesson } from "@/lib/course/model";
import type { Progress } from "@/lib/course/progress";

export async function loadLesson(id: string, signal: AbortSignal) {
  const { response, payload: lesson } = await apiJsonResponse<Lesson>(
    "/api/course?id=" + encodeURIComponent(id), { signal, timeoutMs: 15000 },
  );
  if (!response.ok || !lesson) throw Error("Course unavailable");
  return { lesson, revision: Number(response.headers.get("X-Lesson-Revision")) || 1 };
}
export function loadCatalog(signal: AbortSignal) {
  return apiJson<Record<string, number>>("/api/course?catalog", { signal, timeoutMs: 10000, fallbackMessage: "Course unavailable" });
}
const path = "/api/course/progress";
export function pullProgress(owner: string) {
  return apiJson<Progress[]>(path, { headers: { "X-Course-Owner": owner }, timeoutMs: 2500, cache: "no-store", fallbackMessage: "Progress unavailable" });
}
export async function pushProgress(owner: string, row: Progress) {
  const response = await apiRequest(path, { method: "POST", timeoutMs: 10000, keepalive: true, headers: { "X-Course-Owner": owner }, json: row });
  if (!response.ok) throw Error("Progress unavailable");
}

export function checkCourseStaff(signal: AbortSignal) {
 return apiRequest("/api/course/admin?role=1", {signal});
}
