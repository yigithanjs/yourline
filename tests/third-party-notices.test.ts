import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type PackageManifest = {
  dependencies?: Record<string, string>;
};

function readProjectFile(...segments: string[]): string {
  return readFileSync(path.join(process.cwd(), ...segments), "utf8");
}

describe("third-party distribution notices", () => {
  it("tracks the installed ONNX Runtime Web version and bundled license", () => {
    const packageManifest = JSON.parse(
      readProjectFile("package.json"),
    ) as PackageManifest;
    const notices = readProjectFile("THIRD_PARTY_NOTICES.md");
    const runtimeVersion = packageManifest.dependencies?.["onnxruntime-web"];

    expect(runtimeVersion).toBeTruthy();
    expect(notices).toContain(`Version currently installed: \`${runtimeVersion}\``);
    expect(readProjectFile("public", "licenses", "MIT-ONNX-Runtime.txt")).toContain(
      "Copyright (c) Microsoft Corporation",
    );
  });

  it("ships a GPL text for the distributed chess runtimes", () => {
    const license = readProjectFile("public", "licenses", "GPL-3.0.txt");
    const notices = readProjectFile("THIRD_PARTY_NOTICES.md");

    expect(license).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(notices.match(/public\/licenses\/GPL-3\.0\.txt/g)?.length).toBe(4);
  });

  it("keeps the unresolved Maia upstream placeholder explicit", () => {
    const maiaLicense = readProjectFile("public", "maia2", "LICENSE-Maia-2.txt");
    const notices = readProjectFile("THIRD_PARTY_NOTICES.md");

    expect(maiaLicense).toContain("Copyright (c) [year] [fullname]");
    expect(notices).toContain("Copyright (c) [year] [fullname]");
    expect(notices).toMatch(/Do not\s+replace that placeholder with a guessed owner/);
  });
});
