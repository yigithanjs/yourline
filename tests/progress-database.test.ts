// @vitest-environment node
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, expect, it } from "vitest";

// Execute the deployed SQL shape locally. No network, credentials or real records.
const db = new PGlite();
const alice = "00000000-0000-0000-0000-000000000001";
const bob = "00000000-0000-0000-0000-000000000002";
const signIn = (id: string) => db.exec(`reset role; set role authenticated; set test.uid = '${id}'`);

beforeAll(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${alice}'), ('${bob}');
    create function auth.uid() returns uuid language sql as $$
      select current_setting('test.uid')::uuid
    $$;
    grant usage on schema auth to authenticated;
  `);
  for (const file of [
    "20260508_create_user_rating_sparring_progress.sql",
    "20260611_create_user_atomic_rating_sparring_progress.sql",
    "20260612_create_user_variant_rating_sparring_progress.sql",
    "20261229_course_progress.sql",
    "20261230_sparring_totals.sql",
  ]) {
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  }
}, 30000);

afterAll(async () => { await db.close(); });

it.each(["standard", "atomic", "crazyhouse", "legacy-atomic"])(
  "%s increments persist and another account cannot read them",
  async mode => {
    const variant = mode === "atomic" || mode === "crazyhouse";
    const prefix = variant ? "variant_" : mode === "legacy-atomic" ? "atomic_" : "";
    const table = "user_" + prefix + "rating_sparring_progress";
    const rpc = "increment_" + prefix + "rating_sparring_progress";
    const where = " where bucket = 1500" + (variant ? " and variant = '" + mode + "'" : "");
    const read = () => db.query("select attempts, outplayed from " + table + where);
    await signIn(alice);
    for (const count of [1, 2]) {
      const result = await db.query(`select * from ${rpc}(${variant ? "'" + mode + "'," : ""}1500,2,4)`);
      expect(result.rows[0]).toMatchObject({ attempts: count * 4, outplayed: count * 2 });
    }
    if (mode !== "legacy-atomic") {
      await db.exec("update " + table + " set attempts = 4, outplayed = 1" + where);
      expect((await read()).rows).toEqual([{ attempts: 8, outplayed: 4 }]);
    }
    await signIn(bob);
    expect((await read()).rows).toEqual([]);
  },
);

it("preserves the furthest scene and enforces ownership, anonymous denial and export access", async () => {
  const save = (n: number) => db.query(
    "insert into course_progress values ($1, 'philidor', 1, $2, 15) " +
    "on conflict (user_id, lesson, revision) do update set reached = excluded.reached",
    [alice, n],
  );
  const read = () => db.query("select reached from course_progress");
  await signIn(alice);
  await save(2);
  await save(8);
  await save(3);
  expect((await read()).rows).toEqual([{ reached: 8 }]);
  await signIn(bob);
  expect((await read()).rows).toEqual([]);
  await expect(save(9)).rejects.toThrow(/row-level security/);
  await db.exec("reset role; set role anon");
  await expect(read()).rejects.toThrow(/permission denied/);
  await db.exec("reset role; set role service_role");
  expect((await read()).rows).toEqual([{ reached: 8 }]);
});

it("reports missing release protections without reading user rows", async () => {
  const check = readFileSync("scripts/check-progress-schema.sql", "utf8");
  await db.exec("reset role");
  expect((await db.query(check)).rows).toEqual([]);
  await db.exec("begin; alter table public.course_progress disable row level security");
  try {
    expect((await db.query(check)).rows).toEqual([{ failed_check: "Course progress has row security" }]);
  } finally {
    await db.exec("rollback");
  }
});
