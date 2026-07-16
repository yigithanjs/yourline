import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const STANDARD_RUNTIME_FILES = [
  "components/train/rating-sparring-client.tsx",
  "lib/rating-sparring-set.ts",
  "app/api/lichess/rating-sparring/route.ts",
];

describe("Standard Rating Sparring variant isolation", () => {
  it("does not statically import variant rules or Fairy-Stockfish", () => {
    for (const file of STANDARD_RUNTIME_FILES) {
      const source = readFileSync(path.join(process.cwd(), file), "utf8");
      expect(source).not.toContain("@/lib/variants/");
      expect(source).not.toContain("ffish-es6");
      expect(source).not.toContain("fairy-stockfish");
    }
  });

  it("keeps Standard and variant setup/session composition on shared views", () => {
    const standardSetup = readFileSync(
      path.join(process.cwd(), "components/train/rating-sparring-client.tsx"),
      "utf8",
    );
    const atomicSetup = readFileSync(
      path.join(process.cwd(), "components/train/atomic-rating-sparring-client.tsx"),
      "utf8",
    );
    const standardSession = readFileSync(
      path.join(process.cwd(), "components/quick-play/quick-play-client.tsx"),
      "utf8",
    );
    const atomicSession = readFileSync(
      path.join(process.cwd(), "components/train/atomic-rating-sparring-session.tsx"),
      "utf8",
    );
    const crazyhouseSetup = readFileSync(
      path.join(process.cwd(), "components/train/crazyhouse-rating-sparring-client.tsx"),
      "utf8",
    );
    const crazyhouseSession = readFileSync(
      path.join(process.cwd(), "components/train/crazyhouse-rating-sparring-session.tsx"),
      "utf8",
    );
    const variantSession = readFileSync(
      path.join(process.cwd(), "components/train/variant-rating-sparring-session.tsx"),
      "utf8",
    );

    expect(standardSetup).toContain("RatingSparringSetupView");
    expect(atomicSetup).toContain("RatingSparringSetupView");
    expect(crazyhouseSetup).toContain("RatingSparringSetupView");
    expect(standardSession).toContain("DecisionTrainingSessionView");
    expect(atomicSession).toContain("VariantRatingSparringSession");
    expect(crazyhouseSession).toContain("VariantRatingSparringSession");
    expect(variantSession).toContain("DecisionTrainingSessionView");
    expect(atomicSetup).toContain("metadata: { ...metadata, trainSide: side }");
    expect(crazyhouseSetup).toContain("metadata: { ...metadata, trainSide: side }");
    expect(atomicSetup).toContain("resolveRatingSparringGoal");
    expect(crazyhouseSetup).toContain("resolveRatingSparringGoal");
    expect(atomicSetup).not.toContain("ATOMIC_SCORE_GOAL");
    expect(crazyhouseSetup).not.toContain("CRAZYHOUSE_SCORE_GOAL");
    expect(atomicSetup).toMatch(/onExit=\{\(\) => \{[\s\S]*setActiveSet\(null\);[\s\S]*clearGame\(\);/);
    expect(crazyhouseSetup).toMatch(/onExit=\{\(\) => \{[\s\S]*setActiveSet\(null\);[\s\S]*clearGame\(\);/);
  });

  it("loads Fairy-Stockfish through the managed worker host without document script injection", () => {
    const runtime = readFileSync(
      path.join(process.cwd(), "lib/variants/fairy-stockfish-runtime.ts"),
      "utf8",
    );
    const host = readFileSync(
      path.join(process.cwd(), "public/variant-runtime/fairy-stockfish-host.js"),
      "utf8",
    );

    expect(runtime).toContain("new Worker(FAIRY_STOCKFISH_HOST_URL)");
    expect(runtime).toContain("FAIRY_STOCKFISH_NETWORK_URLS");
    expect(runtime).toContain('options.signal?.addEventListener("abort"');
    expect(runtime).toContain("FairyTimeoutError");
    expect(runtime).not.toContain("document.createElement");
    expect(runtime).not.toContain("document.head");
    expect(host).toContain("importScripts(fairyAssets.scriptUrl)");
    expect(runtime).toContain("networkUrl: FAIRY_STOCKFISH_NETWORK_URLS[this.variant]");
    expect(host).toContain("engine.FS.writeFile");
    expect(host).toContain("setoption name EvalFile value");
    expect(host).toContain("setoption name Use NNUE value true");
    expect(host).toContain('line.includes("NNUE evaluation using") && line.includes(networkFilename.slice(1))');
    expect(host).toContain('engine.postMessage("eval")');
    expect(host).toContain("did not confirm NNUE evaluation");
  });

  it("serves hash-pinned variant networks with immutable caching", () => {
    const nextConfig = readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");

    expect(nextConfig).toContain('source: "/variant-runtime/networks/:path*.nnue"');
    expect(nextConfig).toContain("public, max-age=31536000, immutable");
  });
});
