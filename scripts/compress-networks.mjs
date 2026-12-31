import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";

const { assets } = JSON.parse(readFileSync("docs/public-assets.json", "utf8"));
for (const { path } of assets.filter((asset) => asset.path.endsWith(".nnue"))) {
  const network = readFileSync(path);
  const compressed = gzipSync(network, { level: 6 });
  if (!gunzipSync(compressed).equals(network))
    throw Error("Compression failed for " + path);
  writeFileSync(path + ".gz", compressed);
  console.log(path, network.length, "→", compressed.length);
}
