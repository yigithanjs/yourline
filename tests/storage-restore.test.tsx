import { ensureLocalProgressionScope } from "@/lib/progression-cloud-sync-metadata";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StorageBackupCard } from "@/components/dashboard/storage-backup-card";
import { exportRegisteredStorage, importRegisteredStorage, prepareStorageImport } from "@/lib/storage-registry";

const total = "yourline.trainingSessionTotal.v1";
const sessions = "yourline.trainingSessions.v1";
const focus = "yourline.trainingFocus.v1";
const entry = (key: string, data: unknown) => ({ key, value: { version: 1, data } });
const backup = (...entries: unknown[]) => ({ version: 1, entries });
const old = JSON.stringify({ version: 1, data: 32 });
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(total, old);
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it("rejects a bad or duplicate entry before changing history", () => {
  for (const bad of [entry(sessions, [{}]), entry(total, 1), entry("unregistered", {}), null,
    { key: sessions, value: { version: 20, data: [] } }]) {
    const result = importRegisteredStorage(backup(entry(total, 2), bad));
    expect(result.applied).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(localStorage.getItem(total)).toBe(old);
  }
  expect(() => prepareStorageImport(backup())).toThrow("empty");
});

it("restores the previous values if browser space runs out", () => {
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key === sessions) throw new DOMException("Full", "QuotaExceededError");
    setItem.call(this, key, value);
  });
  const result = importRegisteredStorage(backup(entry(total, 4), entry(focus, null), entry(sessions, [])));
  expect(result.errors).toHaveLength(1);
  expect(result.applied).toHaveLength(0);
  expect(localStorage.getItem(total)).toBe(old);
  expect(localStorage.getItem(focus)).toBeNull();
});

it("round trips an intentionally empty focus plan and excludes unregistered data", () => {
  localStorage.setItem(focus, JSON.stringify(entry(focus, null).value));
  localStorage.setItem("unrelated", "private");
  const data = exportRegisteredStorage();
  expect(JSON.stringify(data)).not.toContain("private");
  localStorage.clear();
  expect(importRegisteredStorage(data).errors).toEqual([]);
  expect(localStorage.getItem(total)).toBe(old);
  expect(JSON.parse(localStorage.getItem(focus)!)).toEqual({ version: 1, data: null });
});

it("waits for confirmation and supports cancelling before restore", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(<StorageBackupCard />));
    const input = host.querySelector("input")!;
    const file = { size: 122, text: async () => JSON.stringify(backup(entry(total, 8))) };
    Object.defineProperty(input, "files", { value: [file] });
    const choose = () => act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    const click = (label: string) => act(async () => {
      Array.from(host.querySelectorAll("button")).find(b => b.textContent === label)!.click();
    });
    await choose();
    await click("Cancel");
    expect(localStorage.getItem(total)).toBe(old);
    await choose();
    expect(localStorage.getItem(total)).toBe(old);
    await click("Restore backup");
    expect(JSON.parse(localStorage.getItem(total)!).data).toBe(8);
    await choose();
    ensureLocalProgressionScope("other");
    localStorage.setItem(total, old);
    await click("Restore backup");
    expect(host.textContent).toContain("Account changed");
    expect(localStorage.getItem(total)).toBe(old);
  } finally {
    await act(async () => root.unmount());
  }
});
