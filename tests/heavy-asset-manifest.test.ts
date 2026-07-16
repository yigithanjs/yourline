import { createHash } from "node:crypto";
import { createReadStream, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type HeavyAssetManifest = {
  version: number;
  assets: Array<{
    baseEnv: string | null;
    bytes: number;
    path: string;
    sha256: string;
  }>;
};

function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

describe("heavy browser asset manifest", () => {
  it(
    "matches the checked-in binaries byte-for-byte",
    async () => {
      const manifestPath = path.join(process.cwd(), "public", "assets-heavy.json");
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as HeavyAssetManifest;

      expect(manifest.version).toBe(1);
      expect(manifest.assets.length).toBeGreaterThan(0);
      for (const asset of manifest.assets) {
        const filePath = path.join(process.cwd(), "public", asset.path);
        expect(statSync(filePath).size, asset.path).toBe(asset.bytes);
        await expect(sha256File(filePath), asset.path).resolves.toBe(asset.sha256);
      }
    },
    60_000,
  );
});
