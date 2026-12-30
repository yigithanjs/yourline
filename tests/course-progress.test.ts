import { beforeEach, expect, it, vi } from "vitest";
import { mergeProgress, remember, resume, saved } from "@/lib/course/progress";
import { GET, POST } from "@/app/api/course/progress/route";

const db = vi.hoisted(() => ({ upsert: vi.fn(), eq: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: {id:"alice"} } }) },
    from: () => ({ upsert: db.upsert, select: () => ({eq: db.eq}) }),
  }),
}));
const row = { lesson: "morphy", revision: 123, total: 5, reached: 3 };
const catalog = { morphy: 123 };
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});

it("recovers Philidor's furthest guest checkpoint without assigning it to an account", () => {
  localStorage.setItem("yourline.course.philidor", "2");
  localStorage.setItem("yourline.archive.philidor.v1", '["lesson"]');
  expect(saved(null, "philidor", 1)?.reached).toBe(9);
  expect(saved("alice", "philidor", 1)).toBeUndefined();
  expect(saved(null, "philidor", 2)).toBeUndefined();
});
it("isolates guest, logins and revisions and queues offline progress until reconnect", () => {
  const send = vi.fn();
  remember("alice", row);
  expect(saved("bob", "morphy", 123)).toBeUndefined();
  expect(saved(null, "morphy", 123)).toBeUndefined();
  expect(mergeProgress("alice", { morphy: 124 }, [row], send)).toEqual({});
  expect(send).not.toHaveBeenCalled();
  expect(mergeProgress("alice", catalog, [{ ...row, reached: 1 }], send)).toEqual({ morphy: row });
  expect(send).toHaveBeenCalledWith(row);
  expect(resume(row, 5)).toBe(3);
  expect(resume(row, 4)).toBe(0);
});
it("keeps completion after replay and merges another device's furthest scene", () => {
  const send = vi.fn();
  const complete = { ...row, reached: 5 };
  mergeProgress("bob", catalog, [complete], send);
  expect(remember("bob", row)).toEqual(complete);
  expect(resume(saved("bob", "morphy", 123), 5)).toBe(0);
  expect(send).not.toHaveBeenCalled();
});

const origin = "https://example.test";
function request(owner: string, body?: object, site = origin) {
  return new Request(origin + "/api/course/progress", {
    method: body ? "POST" : "GET",
    headers: { "X-Course-Owner": owner, origin: site, "Content-Type":"application/json" },
    body: JSON.stringify(body)
  });
}
it("rejects late saves and reads after account switching, bad input and foreign origins", async () => {
  expect((await GET(request("bob"))).status).toBe(403);
  expect((await POST(request("bob", row))).status).toBe(403);
  expect((await POST(request("alice", row, "https://other.test"))).status).toBe(403);
  expect((await POST(request("alice", {...row, user_id: "bob"}))).status).toBe(400);
  expect((await POST(request("alice", {...row, reached: 6}))).status).toBe(400);
  expect(db.upsert).not.toHaveBeenCalled();
});
it("reads and saves only the authenticated student's data", async () => {
  db.upsert.mockResolvedValue({error:null});
  db.eq.mockResolvedValue({data:[row],error:null});
  expect((await POST(request("alice", row))).status).toBe(204);
  expect(db.upsert).toHaveBeenCalledWith({...row, user_id:"alice"});
  expect(await (await GET(request("alice"))).json()).toEqual([row]);
  expect(db.eq).toHaveBeenCalledWith("user_id","alice");
});
