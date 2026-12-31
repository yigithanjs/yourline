"use strict";

const DEFAULT_FAIRY_ASSETS = {
  scriptUrl: "/fairy-stockfish/stockfish.js",
  wasmUrl: "/fairy-stockfish/stockfish.wasm",
  threadWorkerUrl: "/fairy-stockfish/stockfish.worker.js",
};
const DEFAULT_FAIRY_NETWORKS = {
  atomic: "/variant-runtime/networks/atomic-2cf13ff256cc.nnue",
  crazyhouse: "/variant-runtime/networks/crazyhouse-8ebf84784ad2.nnue",
};

let engine = null;
let currentOwnerId = null;
let initializing = false;
let initializationPhase = "idle";
let networkFilename = null;
let nnueConfirmed = false;
let fairyAssets = DEFAULT_FAIRY_ASSETS;

function configuredUrl(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function locateFairyAsset(file) {
  if (file === "stockfish.wasm") return fairyAssets.wasmUrl;
  if (file === "stockfish.worker.js") return fairyAssets.threadWorkerUrl;
  const scriptUrl = new URL(fairyAssets.scriptUrl, self.location.origin);
  return new URL(file, scriptUrl).toString();
}

function reportError(error) {
  self.postMessage({
    type: "error",
    message: error instanceof Error ? error.message : String(error),
  });
}

function trackDownload(body) {
  let last = -Infinity;
  return body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      controller.enqueue(chunk);
      const now = performance.now();
      if (chunk.byteLength && now - last >= 1000) {
        self.postMessage({ type: "downloading" });
        last = now;
      }
    },
  }));
}

async function loadNetwork(url, variant) {
  const location = new URL(url, self.location.origin);
  const local = location.origin === self.location.origin;
  const expectedSize = { atomic: 47721371, crazyhouse: 58534811 }[variant];
  if (local && typeof DecompressionStream !== "undefined" && expectedSize) {
    // Reuse a previous installation without downloading a second copy.
    const cached = await fetch(url, { cache: "only-if-cached", mode: "same-origin" }).catch(() => null);
    if (cached?.ok) {
      const bytes = await cached.arrayBuffer();
      if (bytes.byteLength === expectedSize) return bytes;
    }
    try {
      const packed = await fetch(url + ".gz", { cache: "force-cache" });
      if (packed.ok && packed.body) {
        const stream = trackDownload(packed.body).pipeThrough(new DecompressionStream("gzip"));
        const bytes = await new Response(stream).arrayBuffer();
        if (bytes.byteLength === expectedSize) return bytes;
      }
    } catch {
      // A stale deployment or a browser without streaming gzip can use the original.
    }
  }
  const response = await fetch(url, { cache: "force-cache" });
  if (!response.ok) throw Error("Could not load " + variant + " network (" + response.status + ")");
  return response.body && typeof TransformStream !== "undefined"
    ? new Response(trackDownload(response.body)).arrayBuffer()
    : response.arrayBuffer();
}

async function initialize(variant, assets) {
  if (engine || initializing) return;
  initializing = true;
  try {
    fairyAssets = {
      scriptUrl: configuredUrl(assets?.scriptUrl, DEFAULT_FAIRY_ASSETS.scriptUrl),
      wasmUrl: configuredUrl(assets?.wasmUrl, DEFAULT_FAIRY_ASSETS.wasmUrl),
      threadWorkerUrl: configuredUrl(
        assets?.threadWorkerUrl,
        DEFAULT_FAIRY_ASSETS.threadWorkerUrl,
      ),
    };
    importScripts(fairyAssets.scriptUrl);
    if (typeof Stockfish !== "function") {
      throw new Error("Fairy-Stockfish worker host could not find the engine factory.");
    }
    const networkUrl = configuredUrl(assets?.networkUrl, DEFAULT_FAIRY_NETWORKS[variant]);
    const classical = ["chess960","3check","antichess","racingkings","kingofthehill","horde"].includes(variant);
    if (!networkUrl && !classical) {
      throw new Error(`Fairy-Stockfish has no configured NNUE network for ${variant}.`);
    }
    const [instance, weights] = await Promise.all([
      Stockfish({
        locateFile: locateFairyAsset,
        mainScriptUrlOrBlob: fairyAssets.scriptUrl,
      }),
      classical ? null : loadNetwork(networkUrl, variant),
    ]);
    engine = instance;
    if (weights) {
      const path = new URL(networkUrl, self.location.origin).pathname;
      networkFilename = "/" + path.split("/").at(-1);
      engine.FS.writeFile(networkFilename, new Uint8Array(weights));
    }
    engine.addMessageListener((line) => {
      self.postMessage({ type: "line", line, ownerId: currentOwnerId });
      if (!classical && line.includes("NNUE evaluation using") && line.includes(networkFilename.slice(1))) {
        nnueConfirmed = true;
        self.postMessage({ type: "nnue", filename: networkFilename });
      }
      if (
        line.includes("was not loaded successfully") ||
        line.includes("does not exist") ||
        (!classical && line.includes("classical evaluation enabled")) || line.includes("Invalid value for combo option")
      ) {
        reportError(new Error(`Fairy-Stockfish NNUE initialization failed: ${line}`));
        return;
      }
      if (initializing && line === "readyok") {
        if (!classical && initializationPhase === "options") {
          initializationPhase = "diagnostic";
          engine.postMessage("position startpos");
          engine.postMessage("eval");
          engine.postMessage("isready");
          return;
        }
        if (initializationPhase === "diagnostic" && !nnueConfirmed) {
          reportError(new Error(`Fairy-Stockfish did not confirm NNUE evaluation for ${variant}.`));
          return;
        }
        initializing = false;
        initializationPhase = "ready";
        self.postMessage({ type: "ready" });
      }
    });
    engine.postMessage("uci");
    engine.postMessage(`setoption name UCI_Variant value ${variant==="chess960"?"chess":variant}`);
    if(variant==="chess960") engine.postMessage("setoption name UCI_Chess960 value true");
    if (classical) engine.postMessage("setoption name Use NNUE value false");
    else {
    engine.postMessage(`setoption name EvalFile value ${networkFilename}`);
    engine.postMessage("setoption name Use NNUE value true");
    }
    engine.postMessage("setoption name Threads value 1");
    engine.postMessage("setoption name Hash value 16");
    initializationPhase = "options";
    engine.postMessage("isready");
  } catch (error) {
    initializing = false;
    initializationPhase = "idle";
    reportError(error);
  }
}

self.onmessage = (event) => {
  const message = event.data;
  if (!message || typeof message !== "object") return;
  if (message.type === "init" && typeof message.variant === "string") {
    void initialize(message.variant, message.assets);
    return;
  }
  if (message.type === "command" && typeof message.command === "string") {
    if (!engine) {
      reportError(new Error("Fairy-Stockfish received a command before initialization."));
      return;
    }
    currentOwnerId = typeof message.ownerId === "string" ? message.ownerId : null;
    engine.postMessage(message.command);
    return;
  }
  if (message.type === "terminate") {
    engine?.terminate();
    engine = null;
    self.close();
  }
};
