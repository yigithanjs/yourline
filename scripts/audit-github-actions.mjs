import { spawnSync } from "node:child_process";
import path from "node:path";

const repository = process.env.GITHUB_REPOSITORY?.trim() || "yigithanjs/yourline";
const repositoryRoot = process.cwd();
const secretlintCli = path.join(
  repositoryRoot,
  "node_modules",
  "@secretlint",
  "quick-start",
  "bin",
  "quick-start.js",
);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  return result;
}

const runListResult = run("gh", [
  "run",
  "list",
  "--repo",
  repository,
  "--limit",
  "1000",
  "--json",
  "databaseId,name,event,conclusion",
]);

if (runListResult.status !== 0) {
  process.stderr.write(runListResult.stderr);
  process.exit(1);
}

const runs = JSON.parse(runListResult.stdout);
const retainedLogs = [];
const unavailable = [];

for (const [index, workflowRun] of runs.entries()) {
  const logResult = run("gh", [
    "run",
    "view",
    String(workflowRun.databaseId),
    "--repo",
    repository,
    "--log",
  ]);

  if (logResult.status === 0) {
    retainedLogs.push(
      `RUN ${workflowRun.databaseId} ${workflowRun.name} ${workflowRun.event} ${workflowRun.conclusion}\n${logResult.stdout}`,
    );
  } else {
    unavailable.push(workflowRun.databaseId);
  }

  if ((index + 1) % 25 === 0 || index + 1 === runs.length) {
    console.log(
      `Reviewed ${index + 1}/${runs.length} runs; ${retainedLogs.length} logs available, ${unavailable.length} unavailable.`,
    );
  }
}

const artifactsResult = run("gh", [
  "api",
  `repos/${repository}/actions/artifacts?per_page=1`,
  "--jq",
  ".total_count",
]);

if (artifactsResult.status !== 0) {
  process.stderr.write(artifactsResult.stderr);
  process.exit(1);
}

const artifactCount = Number(artifactsResult.stdout.trim());
const secretlintResult = run(
  process.execPath,
  [
    secretlintCli,
    "--stdinFileName=github-actions.log",
    "--format=compact",
    "--no-color",
    "--no-terminalLink",
  ],
  { input: retainedLogs.join("\n") },
);

if (secretlintResult.stdout) process.stdout.write(secretlintResult.stdout);
if (secretlintResult.stderr) process.stderr.write(secretlintResult.stderr);

console.log(
  `GitHub Actions audit: ${runs.length} runs, ${retainedLogs.length} retained logs, ${unavailable.length} unavailable logs, ${artifactCount} artifacts.`,
);

if (secretlintResult.status !== 0 || unavailable.length > 0 || artifactCount !== 0) {
  if (unavailable.length > 0) {
    console.error(`Unavailable log run IDs: ${unavailable.join(", ")}`);
  }
  process.exitCode = 1;
} else {
  console.log("All retained GitHub Actions logs passed the masked secret scan.");
}
