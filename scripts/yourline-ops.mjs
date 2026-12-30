import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  mkdirSync,
  existsSync,
  unlinkSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";
import { request } from "node:https";
import { parseEnv } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const home = join(homedir(), "YourlineBackups", "automatic");
const hours = 3600000;
const day = 24 * hours;
const maxBytes = 256 * 1024 ** 2;
const history = {
  user_progress: "user_id",
  user_lesson_stars: "user_id,lesson_id",
  user_weak_queue: "user_id,position_id",
  user_daily_quest_days: "user_id,day_key",
  user_rating_sparring_progress: "user_id,bucket",
  user_atomic_rating_sparring_progress: "user_id,bucket",
  user_variant_rating_sparring_progress: "user_id,variant,bucket",
  user_activation: "user_id",
  user_lichess_accounts: "user_id",
  course_progress: "user_id,lesson,revision",
};
const libraries = {
  positions: "id",
  rating_sparring_pools: "variant,bucket,username",
};
const hash = (data) => createHash("sha256").update(data).digest("hex");
const assert = (ok, reason) => {
  if (!ok) throw new Error(reason);
};
const statusPath = join(home, "status.json");
const credentials = join(here, "credentials.dpapi");
const powershell = join(
  process.env.SystemRoot || "C:/Windows",
  "System32/WindowsPowerShell/v1.0/powershell.exe",
);
let stage = "initialization";
let bytes = 0;
let origin, key;

function protect(input, decrypt = false) {
  const method = decrypt ? "Unprotect" : "Protect";
  const command =
    "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;" +
    "[Console]::Write([Convert]::ToBase64String([System.Security.Cryptography.ProtectedData]::" +
    method +
    "([Convert]::FromBase64String([Console]::In.ReadToEnd()),$null,'CurrentUser')))";
  return Buffer.from(
    execFileSync(
      powershell,
      ["-NoProfile", "-NonInteractive", "-Command", command],
      {
        input: input.toString("base64"),
        windowsHide: true,
        maxBuffer: maxBytes,
        timeout: 120000,
        stdio: ["pipe", "pipe", "pipe"],
      },
    ).toString(),
    "base64",
  );
}
function atomic(path, data) {
  const tmp = path + "." + randomUUID() + ".tmp";
  writeFileSync(tmp, data, { flag: "wx" });
  renameSync(tmp, path);
}
function open(file) {
  const value = JSON.parse(
    gunzipSync(protect(readFileSync(join(home, file)), true)),
  );
  assert(value.origin === origin && value.version === 1, "wrong snapshot");
  return value;
}
function save(file, data) {
  const json = JSON.stringify({
    version: 1,
    origin,
    created: Date.now(),
    ...data,
  });
  const path = join(home, file);
  assert(!existsSync(path), "collision");
  const encrypted = protect(gzipSync(json));
  const tmp = path + "." + randomUUID() + ".tmp";
  writeFileSync(tmp, encrypted, { flag: "wx" });
  assert(
    gunzipSync(protect(readFileSync(tmp), true)).toString() === json,
    "roundtrip",
  );
  renameSync(tmp, path);
}
function list(kind) {
  return readdirSync(home)
    .filter(
      (f) =>
        f.startsWith(kind + "-") &&
        /^(history|library)-\d{13}\.json\.gz\.dpapi$/.test(f),
    )
    .sort()
    .reverse();
}
const timestamp = (name) =>
  name ? Number(name.split("-")[1].split(".")[0]) : 0;
function call(path, opts = {}) {
  return new Promise((resolve, reject) => {
    const headers = { "Accept-Encoding": "gzip", ...(opts.headers || {}) };
    if (opts.metrics)
      headers.Authorization =
        "Basic " + Buffer.from("service_role:" + key).toString("base64");
    else {
      headers.apikey = key;
      if (key.startsWith("ey")) headers.Authorization = "Bearer " + key;
    }
    const url = new URL(path, origin);
    assert(url.origin === origin, "wrong origin");
    const req = request(
      url,
      {
        headers,
        method: opts.method || "GET",
        signal: AbortSignal.timeout(30000),
      },
      (res) => {
        const chunks = [];
        res.on("error", reject);
        res.on("data", (buf) => {
          bytes += buf.length;
          if (bytes > maxBytes) res.destroy(new Error("budget"));
          else chunks.push(buf);
        });
        res.on("end", () => {
          try {
            assert(
              res.statusCode >= 200 && res.statusCode < 300,
              "HTTP " + res.statusCode,
            );
            const raw = Buffer.concat(chunks);
            const content =
              raw.length && res.headers["content-encoding"] === "gzip"
                ? gunzipSync(raw)
                : raw;
            resolve({ content, headers: res.headers });
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("error", reject);
    req.end(opts.body);
  });
}
async function rows(table, fields) {
  const out = [],
    seen = new Set();
  let total;
  do {
    const r = await call(
      "/rest/v1/" +
        table +
        "?select=*&order=" +
        fields +
        "&limit=500&offset=" +
        out.length,
      { headers: { Prefer: "count=exact" } },
    );
    const n = Number(r.headers["content-range"]?.split("/")[1]);
    const batch = JSON.parse(r.content);
    total ??= n;
    assert(
      Number.isSafeInteger(n) &&
        n === total &&
        Array.isArray(batch) &&
        (batch.length || n === 0),
      "page count",
    );
    for (const row of batch) {
      const id = JSON.stringify(
        fields.split(",").map((k) => {
          assert(row[k] != null, "key");
          return row[k];
        }),
      );
      assert(!seen.has(id), "duplicate");
      seen.add(id);
      out.push(row);
    }
  } while (out.length < total);
  assert(out.length === total, "incomplete page");
  return out;
}
async function collect(tables) {
  const result = {};
  for (const [table, order] of Object.entries(tables)) {
    stage = table;
    result[table] = await rows(table, order);
  }
  return result;
}
async function courses() {
  stage = "course storage";
  const result = {};
  for (const group of ["live", "draft", "previous", "voice"]) {
    for (let offset = 0; ;) {
      const body = JSON.stringify({
        prefix: group + "/",
        limit: 100,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      const res = await call("/storage/v1/object/list/yourline-courses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
        body,
      });
      const files = JSON.parse(res.content);
      assert(Array.isArray(files), "file list");
      for (const f of files) {
        assert(
          f.id && /^[a-z0-9-]+\.(json|mp3)$/i.test(f.name),
          "unexpected course file",
        );
        const name = group + "/" + f.name;
        const version = hash(
          JSON.stringify([
            origin,
            name,
            f.id,
            f.updated_at,
            f.metadata?.eTag,
            f.metadata?.size,
          ]),
        );
        const file = "asset-" + version + ".json.gz.dpapi";
        if (!existsSync(join(home, file))) {
          const { content } = await call(
            "/storage/v1/object/authenticated/yourline-courses/" + name,
          );
          assert(
            content.length > 0 && content.length === Number(f.metadata.size),
            "asset size",
          );
          save(file, {
            name,
            content: content.toString("base64"),
            sha256: hash(content),
          });
        }
        const item = open(file);
        assert(
          item.name === name &&
            hash(Buffer.from(item.content, "base64")) === item.sha256,
          "invalid asset",
        );
        result[name] = file;
      }
      if (files.length < 100) break;
      offset += files.length;
    }
  }
  return result;
}

async function backup(force = false) {
  const last = list("history")[0];
  if (
    !force &&
    Date.now() - timestamp(last) < day &&
    existsSync(join(home, list("library")[0] || "missing"))
  )
    return;
  let library = list("library")[0];
  stage = "checking library";
  let catalog = library ? open(library).tables : null;
  const data = await collect(history);
  const needsLibrary = () => {
    if (!catalog || Date.now() - timestamp(library) >= 7 * day) return true;
    const ids = new Set(catalog.positions.map((p) => p.id));
    return data.user_weak_queue.some((r) => !ids.has(r.position_id));
  };
  if (needsLibrary()) {
    catalog = await collect(libraries);
    assert(
      catalog.positions.length && catalog.rating_sparring_pools.length,
      "empty library",
    );
    library = "library-" + Date.now() + ".json.gz.dpapi";
    save(library, { tables: catalog });
  }
  const assets = await courses();
  // A second ordered read detects changes while paging. Retry on the next run.
  const check = await collect(history);
  assert(
    hash(JSON.stringify(data)) === hash(JSON.stringify(check)),
    "concurrent update",
  );
  stage = "validating history";
  assert(!needsLibrary(), "missing referenced position");
  const counts = Object.fromEntries(
    Object.entries(data).map(([t, r]) => [t, r.length]),
  );
  assert(
    counts.user_progress && counts.user_lesson_stars && counts.user_weak_queue,
    "empty history",
  );
  if (last) {
    const prior = open(last);
    for (const t of ["user_progress", "user_lesson_stars", "user_weak_queue"])
      assert(counts[t] >= prior.tables[t].length * 0.8, "sudden history drop");
  }
  const filename = "history-" + Date.now() + ".json.gz.dpapi";
  save(filename, { tables: data, assets, library });
  stage = "retention";
  const snapshots = list("history");
  const expire = snapshots
    .slice(30)
    .filter((f) => timestamp(f) < Date.now() - 30 * day);
  if (expire.length) {
    const keep = snapshots.filter((f) => !expire.includes(f)).map(open);
    const referenced = new Set(
      keep.flatMap((s) => [s.library, ...Object.values(s.assets)]),
    );
    for (const file of expire) unlinkSync(join(home, file));
    for (const file of [
      ...list("library"),
      ...readdirSync(home).filter((f) =>
        /^asset-[a-f0-9]{64}\.json\.gz\.dpapi$/.test(f),
      ),
    ]) {
      if (!referenced.has(file)) unlinkSync(join(home, file));
    }
  }
  return counts;
}
function sample(text, name, match = "") {
  const line = text
    .split("\n")
    .find(
      (l) =>
        (l.startsWith(name + "{") || l.startsWith(name + " ")) &&
        l.includes(match),
    );
  const number = Number(line?.split(" ").at(-1));
  assert(Number.isFinite(number), "missing metric");
  return number;
}
async function monitor() {
  stage = "database API";
  const start = Date.now();
  await call("/rest/v1/course_progress?select=lesson&limit=0", {
    method: "HEAD",
  });
  const latency = Date.now() - start;
  stage = "database metrics";
  const raw = (
    await call("/customer/v1/privileged/metrics", { metrics: true })
  ).content.toString();
  assert(sample(raw, "pg_up") === 1, "database down");
  return {
    latencyMs: latency,
    databaseBytes: sample(raw, "pg_database_size_bytes", 'datname="postgres"'),
    availableMemory: sample(raw, "node_memory_MemAvailable_bytes"),
    deadlocks: sample(raw, "pg_stat_database_deadlocks_total"),
    txBytes: sample(raw, "node_network_transmit_bytes_total", 'device="ens'),
  };
}
function verify() {
  const latest = list("history")[0];
  assert(latest, "no snapshot");
  const snapshot = open(latest),
    lib = open(snapshot.library);
  for (const t of Object.keys(history))
    assert(Array.isArray(snapshot.tables[t]), "missing table");
  const ids = new Set(lib.tables.positions.map((r) => r.id));
  assert(
    snapshot.tables.user_weak_queue.every((r) => ids.has(r.position_id)),
    "missing reference",
  );
  for (const [name, file] of Object.entries(snapshot.assets)) {
    const item = open(file);
    assert(
      name === item.name &&
        hash(Buffer.from(item.content, "base64")) === item.sha256,
      "damaged asset",
    );
  }
  return {
    latest,
    library: snapshot.library,
    positions: ids.size,
    reviews: snapshot.tables.user_weak_queue.length,
    courseFiles: Object.keys(snapshot.assets).length,
  };
}
async function run() {
  mkdirSync(home, { recursive: true });
  const mode = process.argv[2] || "run";
  if (mode === "install") {
    const env = parseEnv(readFileSync(".env.local", "utf8"));
    const url = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
    assert(
      url.origin === process.argv[3] &&
        /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url.origin) &&
        env.SUPABASE_SERVICE_ROLE_KEY,
      "configuration",
    );
    writeFileSync(
      credentials,
      protect(
        Buffer.from(
          JSON.stringify({
            origin: url.origin,
            key: env.SUPABASE_SERVICE_ROLE_KEY,
          }),
        ),
      ),
      { flag: "wx" },
    );
    return;
  }
  ({ origin, key } = JSON.parse(protect(readFileSync(credentials), true)));
  if (mode === "verify") {
    console.log(verify());
    return;
  }
  assert(mode === "run" || mode === "backup", "mode");
  let previous = {};
  if (existsSync(statusPath))
    previous = JSON.parse(readFileSync(statusPath, "utf8"));
  const now = Date.now(),
    issues = [];
  let metrics,
    counts = previous.counts;
  try {
    metrics = await monitor();
  } catch {
    issues.push(stage);
  }
  const monitoringBytes = bytes;
  try {
    counts = (await backup(mode === "backup")) || counts;
  } catch {
    issues.push("backup: " + stage);
  }
  const last = timestamp(list("history")[0]);
  if (now - last > 36 * hours) issues.push("backup older than 36h");
  const samples = (previous.samples || []).filter(
    (s) => s.time > now - 31 * day,
  );
  const prev = samples.at(-1),
    delta =
      metrics &&
      prev?.txBytes != null &&
      now - prev.time < day &&
      metrics.txBytes >= prev.txBytes
        ? metrics.txBytes - prev.txBytes
        : null;
  samples.push({
    time: now,
    ...metrics,
    monitoringBytes,
    backupBytes: bytes - monitoringBytes,
    dbTrafficDelta: delta,
  });
  const last24 = samples.filter((s) => now - s.time < day);
  const dbTraffic24h = last24.reduce((v, s) => v + (s.dbTrafficDelta || 0), 0);
  const ownBytes24h = last24.reduce(
    (v, s) => v + s.monitoringBytes + s.backupBytes,
    0,
  );
  if (metrics?.databaseBytes > 350e6) issues.push("database above 350 MB");
  if (metrics?.latencyMs > 3500 && prev?.latencyMs > 3500)
    issues.push("slow database");
  if (metrics?.availableMemory < 32e6 && prev?.availableMemory < 32e6)
    issues.push("low available memory");
  if (metrics?.deadlocks > prev?.deadlocks) issues.push("database deadlock");
  if (dbTraffic24h > 120e6) issues.push("DB traffic over 120 MB in 24h");
  if (ownBytes24h > 50e6) issues.push("monitor and backup traffic over 50 MB");
  const report = {
    checked: new Date(now),
    lastBackup: last ? new Date(last) : null,
    issues,
    metrics,
    dbTraffic24h,
    ownBytes24h,
    counts,
  };
  atomic(statusPath, JSON.stringify({ ...report, samples }, null, 2));
  console.log(JSON.stringify(report));
  if (issues.length) process.exitCode = 2;
}
run().catch((e) => {
  console.error(
    "Yourline maintenance failed at " + stage + " (" + (e.code || e.name) + ")",
  );
  process.exitCode = 1;
});
