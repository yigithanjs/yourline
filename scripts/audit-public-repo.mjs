import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const repositoryRoot = process.cwd();

function git(args, options = {}) {
  return execFileSync("git", args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...options,
  });
}

function normalize(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function commitExists(ref) {
  try {
    git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

function resolveMainAuditRef() {
  if (process.env.GITHUB_EVENT_PATH) {
    try {
      const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
      const pullRequestBase = event.pull_request?.base?.sha;
      if (pullRequestBase && commitExists(pullRequestBase)) return pullRequestBase;
    } catch {
      // Fall through to Git references when the event file is unavailable or malformed.
    }
  }

  for (const candidate of ["refs/heads/main", "refs/remotes/origin/main"]) {
    if (commitExists(candidate)) return candidate;
  }

  return "HEAD";
}

function isForbidden(filePath) {
  const normalized = normalize(filePath);
  const lower = normalized.toLowerCase();
  const base = path.posix.basename(lower);

  if (lower === ".env.example") return false;
  if (base === ".env" || base.startsWith(".env.")) return true;
  if (["debug.log", "tsconfig.tsbuildinfo", "next-env.d.ts"].includes(base)) return true;
  if (/\.(pem|key|p12|pfx|sqlite|sqlite3|db)$/i.test(base)) return true;

  return [
    ".agents/",
    ".codex/",
    ".codex-artifacts/",
    "_context/",
    "data/",
    "rivals_pp/",
  ].some((prefix) => lower.startsWith(prefix));
}

const failures = [];
const tracked = git(["ls-files", "-z"])
  .split("\0")
  .filter(Boolean)
  .map(normalize);

for (const required of [
  "LICENSE",
  "README.md",
  "SECURITY.md",
  "CONTRIBUTING.md",
  "THIRD_PARTY_NOTICES.md",
  "docs/public-source-boundary.md",
  "docs/public-release-checklist.md",
  "docs/public-assets.json",
]) {
  if (!tracked.includes(required)) failures.push(`required public file is not tracked: ${required}`);
}

for (const filePath of tracked) {
  if (isForbidden(filePath)) failures.push(`forbidden tracked path: ${filePath}`);

  const absolutePath = path.join(repositoryRoot, ...filePath.split("/"));
  if (!existsSync(absolutePath)) continue;
  const size = statSync(absolutePath).size;
  if (size >= 100 * 1024 * 1024) {
    failures.push(`tracked file reaches GitHub's 100 MiB hard limit: ${filePath} (${size} bytes)`);
  }
}

const historicalPaths = git([
  "log",
  "--all",
  "--full-history",
  "--name-only",
  "--format=",
])
  .split(/\r?\n/)
  .map((entry) => normalize(entry.trim()))
  .filter(Boolean);

for (const filePath of new Set(historicalPaths)) {
  if (isForbidden(filePath)) failures.push(`forbidden path appears in reachable history: ${filePath}`);
}

const mergeCommits = git(["rev-list", "--min-parents=2", resolveMainAuditRef()]).trim();
if (mergeCommits) failures.push("main contains merge commits; use focused squash merges");

const envExample = git(["show", "HEAD:.env.example"]);
for (const line of envExample.split(/\r?\n/)) {
  const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
  if (!match) continue;
  const [, name, value] = match;
  const safe =
    value === "" ||
    value.startsWith("YOUR_") ||
    value === "yourline" ||
    value === "https://www.yourline.app" ||
    value === "http://localhost:3000/api/auth/lichess/callback";
  if (!safe) failures.push(`.env.example has a non-placeholder value for ${name}`);
}

if (failures.length > 0) {
  console.error("Public repository audit failed:");
  for (const failure of [...new Set(failures)]) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `Public repository audit passed (${tracked.length} tracked files, ${new Set(historicalPaths).size} historical paths).`,
  );
}
