import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type PackageManifest = {
  dependencies?: Record<string, string>;
  license?: string;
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
    const packageManifest = JSON.parse(
      readProjectFile("package.json"),
    ) as PackageManifest;
    const rootLicense = readProjectFile("LICENSE");
    const license = readProjectFile("public", "licenses", "GPL-3.0.txt");
    const notices = readProjectFile("THIRD_PARTY_NOTICES.md");

    expect(packageManifest.license).toBe("GPL-3.0-or-later");
    expect(rootLicense).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(license).toContain("GNU GENERAL PUBLIC LICENSE");
    expect(notices.match(/public\/licenses\/GPL-3\.0\.txt/g)?.length).toBe(4);
  });

  it("ships the corrected official Maia-2 attribution and provenance", () => {
    const maiaLicense = readProjectFile("public", "maia2", "LICENSE-Maia-2.txt");
    const notices = readProjectFile("THIRD_PARTY_NOTICES.md");

    expect(maiaLicense).toContain("Copyright (c) 2024 CSSLab");
    expect(maiaLicense).not.toContain("[year]");
    expect(notices).toContain("Copyright (c)\n2024 CSSLab");
    expect(notices).toContain(
      "7217027d0fbfd8073b8883cfddb5036d8e30ab422b453498010eefacdf1089b4",
    );
  });

  it("pins immutable source revisions for GPL browser dependencies", () => {
    const notices = readProjectFile("THIRD_PARTY_NOTICES.md");

    expect(notices).toContain("7179b0e472ffafa397a4a5db7aeffb8fdcdb7ac5");
    expect(notices).toContain("602fd7e1a571a2be71f242942db90483731f2a1f");
    expect(notices).toContain("efb3193d0029c4d125a1b19964667f6ba7454bbc");
    expect(notices).toContain("5589ea54f322e8e76c199440e55ae39fe5d3b09c");
  });
});
