import { describe, expect, it } from "vitest";

import { assetDirectoryUrl, joinAssetUrl } from "@/lib/asset-urls";

describe("browser asset URLs", () => {
  it("joins local and external asset roots without duplicate slashes", () => {
    expect(joinAssetUrl("/maia2/", "/models/model.onnx")).toBe(
      "/maia2/models/model.onnx",
    );
    expect(joinAssetUrl("https://cdn.example/assets/", "networks/a.nnue")).toBe(
      "https://cdn.example/assets/networks/a.nnue",
    );
    expect(assetDirectoryUrl("https://cdn.example/maia", "ort")).toBe(
      "https://cdn.example/maia/ort/",
    );
  });
});
