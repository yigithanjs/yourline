import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import z from "node:zlib";
import assert from "node:assert/strict";
import { homedir } from "node:os";
const root = path.join(homedir(), "YourlineBackups", "automatic");
const dp = (a, input) =>
  Buffer.from(
    execFileSync(
      path.join(
        process.env.SystemRoot,
        "System32/WindowsPowerShell/v1.0/powershell.exe",
      ),
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Add-Type -AssemblyName System.Security;[Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::" +
          a +
          "([Convert]::FromBase64String([Console]::In.ReadToEnd()),$null,'CurrentUser')))",
      ],
      {
        input: input.toString("base64"),
        maxBuffer: 150000000,
        windowsHide: true,
      },
    ).toString(),
    "base64",
  );
const read = (file) =>
  JSON.parse(
    z.gunzipSync(dp("Unprotect", fs.readFileSync(path.join(root, file)))),
  );
const snapshot = read(
    fs
      .readdirSync(root)
      .filter((f) => /^history-\d+.json.gz.dpapi$/.test(f))
      .sort()
      .at(-1),
  ),
  data = { rows: snapshot.tables, ...read(snapshot.library).tables },
  name = "yl-restore-" + crypto.randomUUID();
const docker = (a, input) =>
  execFileSync("docker", a, {
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
    maxBuffer: 50000000,
  }).trim();
const sql = (s) =>
  docker(
    [
      "exec",
      "-i",
      name,
      "psql",
      "-XqAt",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    s,
  );
const file = (f) => fs.readFileSync(f, "utf8");
docker([
  "run",
  "--rm",
  "-d",
  "--network=none",
  "--name",
  name,
  "-e",
  "POSTGRES_HOST_AUTH_METHOD=trust",
  "postgres:17-alpine",
]);
try {
  docker([
    "exec",
    name,
    "sh",
    "-ec",
    "for i in $(seq 1 40); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 1; done; exit 1",
  ]);
  sql(
    "create role anon; alter default privileges grant execute on functions to anon;create role authenticated;create role service_role bypassrls;create schema auth; create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$; grant usage on schema auth to authenticated;",
  );
  const dir = "supabase/migrations/";
  for (const f of fs
    .readdirSync(dir)
    .sort()
    .filter((x) => x.endsWith(".sql"))) {
    sql(file(dir + f));
    if (f.startsWith("20260203"))
      sql("alter table positions alter column id type uuid using id::uuid");
  }
  const copy = (t, r) => {
    assert(/^[a-z_]+$/.test(t) || t === "auth.users");
    if (!r.length) return;

    const cols = sql(
      "select column_name from information_schema.columns where table_schema='" +
        (t === "auth.users" ? "auth" : "public") +
        "' and table_name='" +
        t.split(".").at(-1) +
        "'",
    ).split("\n");
    const missing = Object.keys(r[0]).filter((x) => !cols.includes(x));
    if (missing.length) {
      console.log("extra columns", t, missing);
      throw Error("schema differs");
    }
    for (let start = 0; start < r.length; start += 500) {
      const input = JSON.stringify(r.slice(start, start + 500)).replaceAll(
        "'",
        "''",
      );
      sql(
        "insert into " +
          t +
          " select * from json_populate_recordset(null::" +
          t +
          ",'" +
          input +
          "');",
      );
    }
    assert.equal(Number(sql("select count(*) from " + t)), r.length);
    console.log(t, r.length);
  };
  copy(
    "auth.users",
    [
      ...new Set(
        Object.values(data.rows)
          .flat()
          .map((r) => r.user_id),
      ),
    ].map((id) => ({ id })),
  );
  copy("positions", data.positions);
  copy("rating_sparring_pools", data.rating_sparring_pools);
  for (const [t, rows] of Object.entries(data.rows)) copy(t, rows);
  assert.equal(sql(file("scripts/check-progress-schema.sql")), "");
  console.log("Restore passed");
} catch (e) {
  console.log(
    "failed",
    e.stderr
      ?.split("\n")
      .filter((l) => l.startsWith("ERROR:"))
      .map((l) => l.split("(")[0].slice(0, 70)) || e.name,
  );
  process.exitCode = 1;
} finally {
  docker(["rm", "-f", name]);
}
