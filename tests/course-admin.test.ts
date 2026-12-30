import { it, beforeEach, expect, vi } from "vitest";
import { GET, POST } from "@/app/api/course/admin/route";
import { GET as learner } from "@/app/api/course/route";
import { newLesson } from "@/lib/course/model";

const state = vi.hoisted(() => ({
  account: null as unknown,
  files: new Map<string, string>(),
  update: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.account } }) },
  }),
}));
vi.mock("@/lib/supabase/private-data", () => ({
  createPrivateDataClient: () => ({
    storage: {
      from: () => ({
        list: async (folder: string) => ({
          data: [...state.files.keys()]
            .filter((k) => k.startsWith(folder + "/"))
            .map((k) => ({ name: k.slice(folder.length + 1), updated_at: '2026-12-29T12:00:00Z' })),
        }),
        upload: async (key: string, data: string) => {
          state.files.set(key, data);
          return {};
        },
        download: async (key: string) => ({
          data: { text: async () => state.files.get(key)! },
        }),
        remove: async (keys: string[]) => {
          keys.forEach((k) => state.files.delete(k));
          return {};
        },
      }),
    },
    auth: {
      admin: {
        listUsers: async () => ({
          data: {
            users: [
              {
                id: "a",
                email: "staff@example.org",
                app_metadata: {},
                privateField: "sensitive",
              },
            ],
          },
        }),
        updateUserById: state.update,
      },
    },
  }),
}));
const url = "http://localhost:3245/api/course/admin";
const post = (payload: unknown, origin = "http://localhost:3245") =>
  POST(
    new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify(payload),
    }),
  );
const lesson = newLesson("anderssen");
lesson.scenes[0].text = "Test introduction";
const owner = { id: "owner", email_confirmed_at: "verified", app_metadata: {} };
const getLive = () =>
  learner(new Request(url.replace("/admin", "?id=anderssen")));
beforeEach(() => {
  vi.stubEnv("COURSE_ADMIN_ID", "owner");
  state.files.clear();
  state.account = null;
});
it("ignores client-controlled roles and cross-site requests", async () => {
  for (const account of [
    null,
    { ...owner, email_confirmed_at: null },
    { ...owner, id: "student", user_metadata: { course_editor: true } },
  ]) {
    state.account = account;
    expect((await GET(new Request(url + "?users=1"))).status).toBe(403);
    expect((await post({ action: "draft", lesson })).status).toBe(403);
  }
  state.account = owner;
  expect(
    (await post({ action: "draft", lesson }, "https://elsewhere.example"))
      .status,
  ).toBe(403);
  expect(state.files.size).toBe(0);
});
it("keeps draft lessons private and reserves publishing and roles for the owner", async () => {
  state.account = {
    ...owner,
    id: "staff",
    app_metadata: { course_editor: true },
  };
  expect((await post({ action: "draft", lesson })).status).toBe(200);
  expect((await getLive()).status).toBe(404);
  expect((await post({ action: "publish", lesson, base: null })).status).toBe(
    403,
  );
  expect((await post({ action: "editor", enable: true })).status).toBe(403);
  expect((await GET(new Request(url + "?users=1"))).status).toBe(403);
  state.account = owner;
  const users = await GET(new Request(url + "?users=1"));
  expect(await users.text()).not.toContain("sensitive");
  expect((await post({ action: "publish", lesson, base: null })).status).toBe(
    200,
  );
  const live = await getLive();
  const revision = Date.parse("2026-12-29T12:00:00Z");
  expect(live.headers.get("X-Lesson-Revision")).toBe(String(revision));
  expect(await live.json()).toEqual(lesson);
  const catalog = await learner(new Request(url.replace("/admin", "?catalog")));
  expect(await catalog.json()).toEqual({ philidor: 1, anderssen: revision });
  expect((await post({ action: "publish", lesson, base: null })).status).toBe(
    409,
  );
  expect(
    (await post({ action: "withdraw", lesson, base: lesson })).status,
  ).toBe(200);
  expect((await getLive()).status).toBe(404);
  expect(state.files.has("previous/anderssen.json")).toBe(true);
});

it("restores a prior revision, leaves the draft alone and rejects a stale rollback", async () => {
  state.account = owner;
  const revised = structuredClone(lesson);
  revised.scenes[0].text = "Second revision";
  expect((await post({ action: "publish", lesson, base: null })).status).toBe(200);
  expect((await post({ action: "draft", lesson: revised })).status).toBe(200);
  expect((await post({ action: "publish", lesson: revised, base: lesson })).status).toBe(200);
  const versions = await (await GET(new Request(url + "?id=anderssen"))).json();
  expect(versions).toEqual({ draft: revised, live: revised, previous: lesson });
  const restore = { action: "publish", lesson: versions.previous, base: versions.live };
  expect((await post(restore)).status).toBe(200);
  expect((await post(restore)).status).toBe(409);
  expect(await (await getLive()).json()).toEqual(lesson);
  expect(await (await GET(new Request(url + "?id=anderssen"))).json()).toEqual({
    draft: revised, live: lesson, previous: revised,
  });
  const invalid = { ...revised, scenes: [{ ...revised.scenes[0], fen: "invalid" }] };
  expect((await post({ action: "publish", lesson: invalid, base: lesson })).status).toBe(400);
  expect(await (await getLive()).json()).toEqual(lesson);
});
