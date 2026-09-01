import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const repositoryRoot = process.cwd();
const SOURCE_ROOTS = ["app/", "components/", "lib/"];
const BROWSER_SUPABASE_ALLOWLIST = new Set([
  "lib/auth/browser-client.ts",
]);

function listSourceFiles() {
  return execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
    { cwd: repositoryRoot, encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean)
    .map((filePath) => filePath.replaceAll("\\", "/"))
    .filter((filePath) => existsSync(filePath))
    .filter((filePath) => SOURCE_ROOTS.some((root) => filePath.startsWith(root)))
    .filter((filePath) => /\.[cm]?[jt]sx?$/.test(filePath));
}

const failures = [];
const directApiFetchPattern = /\bfetch\s*\(\s*(?:["']\/api(?:\/|\?)|`\/api(?:\/|\?))/s;
const browserSupabaseImport = /from\s+["']@\/lib\/supabase\/client["']/;
const browserSupabaseFactoryImport =
  /import\s+\{[^}]*\bcreateBrowserClient\b[^}]*\}\s+from\s+["']@supabase\/ssr["']/s;
const genericApiClientImport = /from\s+["']@\/lib\/api\/client["']/;
const mutationRouteExport = /export\s+async\s+function\s+(?:POST|PUT|PATCH|DELETE)\b/;
const sameOriginMutationGuard = /\bisSameOriginMutation\s*\(/;
const unboundedInboundJsonRead = /\brequest\.json\s*\(/;

for (const filePath of listSourceFiles()) {
  const source = readFileSync(filePath, "utf8");

  if (!filePath.startsWith("lib/api/") && directApiFetchPattern.test(source)) {
    failures.push(`${filePath}: call a feature API client instead of fetch(\"/api/...\")`);
  }

  if (
    filePath.startsWith("components/") &&
    genericApiClientImport.test(source)
  ) {
    failures.push(`${filePath}: components must import a feature client, not the transport client`);
  }

  if (
    browserSupabaseImport.test(source) &&
    !BROWSER_SUPABASE_ALLOWLIST.has(filePath)
  ) {
    failures.push(`${filePath}: new browser Supabase access is forbidden; use the BFF boundary`);
  }

  if (
    browserSupabaseFactoryImport.test(source) &&
    filePath !== "lib/supabase/client.ts"
  ) {
    failures.push(
      `${filePath}: create the browser Supabase client only in lib/supabase/client.ts`,
    );
  }

  if (
    /^lib\/api\/(?!client\.ts$|contracts\/).+-client\.ts$/.test(filePath) &&
    !/^import\s+["']client-only["'];/m.test(source)
  ) {
    failures.push(`${filePath}: feature API clients must declare the client-only boundary`);
  }

  if (
    filePath.startsWith("app/api/") &&
    mutationRouteExport.test(source) &&
    !sameOriginMutationGuard.test(source)
  ) {
    failures.push(`${filePath}: mutation routes must verify same-origin provenance`);
  }

  if (filePath.startsWith("app/api/") && unboundedInboundJsonRead.test(source)) {
    failures.push(`${filePath}: use readJsonBody for bounded inbound JSON`);
  }
}

for (const allowedPath of BROWSER_SUPABASE_ALLOWLIST) {
  const source = readFileSync(allowedPath, "utf8");
  if (!browserSupabaseImport.test(source)) {
    failures.push(
      `${allowedPath}: remove this resolved exception from BROWSER_SUPABASE_ALLOWLIST`,
    );
  }
}

if (failures.length > 0) {
  console.error("Architecture boundary audit failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(
    `Architecture boundary audit passed (${BROWSER_SUPABASE_ALLOWLIST.size} centralized browser Supabase boundary).`,
  );
}
