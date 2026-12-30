import { beforeEach, expect, it, vi } from "vitest";
import { resumeSparring, sparringLogin } from "@/lib/sparring-return";

const user = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/browser-client", () => ({readBrowserSessionUser: user}));

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  user.mockResolvedValue({id: "fixture"});
});

for (const mode of ["standard", "atomic", "crazyhouse"] as const) {
  it(mode + " saves once on the authenticated return, then removes the temporary game", async () => {
    const set = { id: "set", title: "Game", ...(mode === "standard"
      ? {ratingSparring:{}, positions:[1,2,3,4]}
      : {metadata:{variant: mode}, moments:[1,2,3,4]}) };
    const destination = new URL(sparringLogin(mode, set), location.href).searchParams.get("next");
    history.replaceState(null, "", destination);
    const save = vi.fn().mockResolvedValue(undefined);
    const resume = () => resumeSparring(mode, new AbortController().signal, save);
    user.mockResolvedValueOnce(null);
    expect(await resume()).toBeNull();
    expect(save).not.toHaveBeenCalled();
    expect(await resume()).toEqual(set);
    expect(await resume()).toBeNull();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(set);
    expect(sessionStorage.length).toBe(0);
    expect(location.search).toBe("");
  });
}
it("leaves failed saves recoverable but expires stale games", async () => {
  const set = { id:"game", title:"Game", ratingSparring:{}, positions:[1,2,3,4] };
  history.replaceState(null,"","/train/rating-sparring?prepared=1");
  sparringLogin("standard", set);
  const save = vi.fn().mockRejectedValueOnce(Error("storage"));
  const resume = () => resumeSparring("standard", new AbortController().signal, save);
  await expect(resume()).rejects.toThrow("storage");
  expect(sessionStorage.length).toBe(1);
  const clock = vi.spyOn(Date,"now").mockReturnValue(Date.now() + 1800001);
  try {
    await expect(resume()).rejects.toThrow("no longer available");
    expect(save).toHaveBeenCalledTimes(1);
    expect(sessionStorage.length).toBe(0);
  } finally { clock.mockRestore(); }
});

it("does not save into a mismatched library or consume a newer prepared game", async () => {
  const set = { id: "first", title: "Game", ratingSparring: {}, positions: [1,2,3,4] };
  history.replaceState(null, "", "/train/rating-sparring?prepared=1");
  sparringLogin("standard", set);
  const save = vi.fn(async () => { sparringLogin("standard", { ...set, id: "newer" }); });
  const signal = new AbortController().signal;
  await expect(resumeSparring("standard", signal, save, "other")).rejects.toThrow("Account changed");
  expect(save).not.toHaveBeenCalled();
  expect(await resumeSparring("standard", signal, save, "fixture")).toBeNull();
  expect(location.search).toBe("?prepared=1");
  expect(await resumeSparring("standard", signal, vi.fn(), "fixture")).toMatchObject({ id: "newer" });
});

it("never rewrites a different route when IndexedDB finishes late", async () => {
  const set = { id: "first", title: "Game", ratingSparring: {}, positions: [1,2,3,4] };
  history.replaceState(null, "", "/train/rating-sparring?prepared=1");
  sparringLogin("standard", set);
  const save = async () => { history.replaceState(null, "", "/dashboard"); };
  expect(await resumeSparring("standard", new AbortController().signal, save, "fixture")).toBeNull();
  expect(location.pathname).toBe("/dashboard");
});
