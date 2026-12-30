// Only runs in a disposable, network-disabled container. No host volumes or credentials.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const name = "yourline-beta-" + randomUUID();
const docker = (args, input) => execFileSync("docker", args, {
  input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"],
}).trim();
const run = (...args) => docker(["exec", name, ...args]);
const sql = (text, db = "postgres") => docker(["exec", "-i", name,
  "psql", "-XqAt", "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1"], text);
const read = file => readFileSync(file, "utf8");
const dir = "supabase/migrations/";
const files = readdirSync(dir).filter(f => f.endsWith(".sql")).sort();
const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const snapshot = db => ["user_progress","user_lesson_stars","user_weak_queue","user_rating_sparring_progress"]
  .map(table => sql(`select md5(string_agg(row_to_json(t)::text, ',' order by row_to_json(t)::text)) from public.${table} t`, db));
docker(["run", "-d", "--rm", "--network=none", "--name", name, "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:17-alpine"]);
try {
  run("sh","-ec","for i in $(seq 1 40); do pg_isready -h 127.0.0.1 -U postgres && exit 0; sleep 1; done; exit 1");
  sql(`create role anon; alter default privileges grant execute on functions to anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${owner}'), ('${other}');`);
  for (const file of files.filter(f => f < "20261229")) {
    console.log(file);
    sql(read(dir + file));
    // The historical positions script declares text. The deployed schema expected
    // by the subsequent weak queue FK uses UUID. Only adapt our empty fixture.
    if (file === "20260203_create_positions.sql")
      sql("alter table positions alter column id type uuid using id::uuid");
  }
  sql(`insert into user_progress(user_id,total_sessions) values ('${owner}',97);
    insert into user_lesson_stars(user_id,lesson_id,best_stars,best_accuracy,attempts,last_accuracy)
      values ('${owner}','origins-greco-manuscripts',3,96,4,72),
             ('${owner}','origins-ruy-lopez-foundations',2,80,3,73);
    insert into positions(id,fen,starting_eval,difficulty,phase,master_name,opponent_name,player_color,master_line)
      select md5(i::text)::uuid,'fixture',0,2000,'opening','Fixture','Test','white','[]' from generate_series(1,318) i;
    insert into user_weak_queue(user_id,position_id,next_review_at,attempts,last_accuracy,deleted_at,interval_days)
      select '${owner}',md5(i::text)::uuid,now(),2,case when i>306 then 96 else 54 end,
             case when i>306 then now()-interval '90 days' else null end,2 from generate_series(1,318) i;
    insert into user_rating_sparring_progress(user_id,bucket,attempts,outplayed) values ('${owner}',1500,10,7);`);
  const history = read("scripts/check-classic-history.sql");
  const baseline = sql(history);
  assert.match(baseline, /active_reviews\|306\|/);
  assert.match(baseline, /fixed_reviews\|12\|/);
  assert.match(baseline, /lesson_results\|2\|/);
  const before = snapshot();
  assert.ok(before.every(Boolean));
  run("pg_dump","-U","postgres","-Fc","-f","/tmp/before.dump","postgres");
  run("createdb","-U","postgres","restored");
  run("pg_restore","-U","postgres","-d","restored","--exit-on-error","/tmp/before.dump");
  assert.deepEqual(snapshot("restored"),before);
  for (const file of ["20261229_course_progress.sql","20261230_sparring_totals.sql"]) sql(read(dir + file),"restored");
  assert.deepEqual(snapshot("restored"),before);
  assert.equal(sql(history, "restored"), baseline);
  sql("alter table auth.users add column created_at timestamptz default now()", "restored");
  sql(read("scripts/beta-metrics.sql"), "restored");
  assert.equal(sql(read("scripts/check-progress-schema.sql"),"restored"),"");
  const asUser = (id, query) => sql(`set role authenticated; set test.uid = '${id}'; ${query}`, "restored");
  asUser(owner, `insert into course_progress(user_id,lesson,revision,reached,total) values ('${owner}','philidor',1,7,15)`);
  assert.equal(asUser(other,"select count(*) from course_progress"),"0");
  assert.equal(asUser(owner,"select reached from course_progress"),"7");
  assert.equal(asUser(owner,"select attempts from increment_rating_sparring_progress(1500,1,1)"),"11");
  console.log("PASS: isolated restore, two migrations, 306 active and 12 fixed reviews, current and retired stars, totals, course isolation and rating increment");
} finally {
  docker(["rm", "-f", name]);
}
