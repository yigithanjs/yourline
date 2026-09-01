import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";

const repositoryRoot = process.cwd();
const secretlintCli = path.join(
  repositoryRoot,
  "node_modules",
  "@secretlint",
  "quick-start",
  "bin",
  "quick-start.js",
);

function runSecretlint(args, input) {
  const result = spawnSync(process.execPath, [secretlintCli, ...args], {
    cwd: repositoryRoot,
    encoding: "utf8",
    input,
    maxBuffer: 64 * 1024 * 1024,
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  return result.status ?? 2;
}

const currentStatus = runSecretlint([
  "**/*",
  "--format=compact",
  "--no-color",
  "--no-terminalLink",
]);

const historyPatch = execFileSync(
  "git",
  [
    "log",
    "--all",
    "--full-history",
    "-p",
    "--",
    ".",
    ":(exclude)package-lock.json",
    ":(exclude)public/**/*.wasm",
    ":(exclude)public/**/*.onnx",
    ":(exclude)public/**/*.nnue",
  ],
  {
    cwd: repositoryRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  },
);

const historyStatus = runSecretlint(
  [
    "--stdinFileName=history.patch",
    "--format=compact",
    "--no-color",
    "--no-terminalLink",
  ],
  historyPatch,
);

if (currentStatus !== 0 || historyStatus !== 0) {
  console.error("Secret audit failed. Values are masked by Secretlint.");
  process.exitCode = 1;
} else {
  console.log("Secret audit passed for the current tree and reachable patch history.");
}
