import { createHash } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";

const repositoryRoot = process.cwd();
const manifestPath = path.join(repositoryRoot, "docs", "public-assets.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.assets)) {
  throw new Error("Unsupported public asset manifest");
}

async function sha256(filePath) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(filePath), hash);
  return hash.digest("hex");
}

const failures = [];

for (const asset of manifest.assets) {
  const filePath = path.join(repositoryRoot, ...asset.path.split("/"));
  try {
    const actual = await sha256(filePath);
    if (actual !== asset.sha256) {
      failures.push(`${asset.path}: expected ${asset.sha256}, received ${actual}`);
    }
  } catch (error) {
    failures.push(`${asset.path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failures.length > 0) {
  console.error("Public asset verification failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Verified ${manifest.assets.length} public runtime assets.`);
}
