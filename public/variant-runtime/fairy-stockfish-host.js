"use strict";

const FAIRY_SCRIPT_URL = "/fairy-stockfish/stockfish.js";
const FAIRY_WASM_URL = "/fairy-stockfish/stockfish.wasm";
const FAIRY_THREAD_WORKER_URL = "/fairy-stockfish/stockfish.worker.js";
const FAIRY_NETWORKS = {
  atomic: "/variant-runtime/networks/atomic-2cf13ff256cc.nnue",
  crazyhouse: "/variant-runtime/networks/crazyhouse-8ebf84784ad2.nnue",
};

let engine = null;
let currentOwnerId = null;
let initializing = false;
let initializationPhase = "idle";
let networkFilename = null;
let nnueConfirmed = false;

function locateFairyAsset(file) {
  if (file === "stockfish.wasm") return FAIRY_WASM_URL;
  if (file === "stockfish.worker.js") return FAIRY_THREAD_WORKER_URL;
  return `/fairy-stockfish/${file}`;
}

function reportError(error) {
  self.postMessage({
    type: "error",
    message: error instanceof Error ? error.message : String(error),
  });
}

async function initialize(variant) {
  if (engine || initializing) return;
  initializing = true;
  try {
    importScripts(FAIRY_SCRIPT_URL);
    if (typeof Stockfish !== "function") {
      throw new Error("Fairy-Stockfish worker host could not find the engine factory.");
    }
    engine = await Stockfish({
      locateFile: locateFairyAsset,
      mainScriptUrlOrBlob: FAIRY_SCRIPT_URL,
    });
    const networkUrl = FAIRY_NETWORKS[variant];
    if (!networkUrl) {
      throw new Error(`Fairy-Stockfish has no configured NNUE network for ${variant}.`);
    }
    const networkResponse = await fetch(networkUrl, { cache: "force-cache" });
    if (!networkResponse.ok) {
      throw new Error(
        `Fairy-Stockfish could not load the ${variant} NNUE network (${networkResponse.status}).`,
      );
    }
    networkFilename = `/${networkUrl.split("/").at(-1)}`;
    engine.FS.writeFile(networkFilename, new Uint8Array(await networkResponse.arrayBuffer()));
    engine.addMessageListener((line) => {
      self.postMessage({ type: "line", line, ownerId: currentOwnerId });
      if (line.includes("NNUE evaluation using") && line.includes(networkFilename.slice(1))) {
        nnueConfirmed = true;
        self.postMessage({ type: "nnue", filename: networkFilename });
      }
      if (
        line.includes("was not loaded successfully") ||
        line.includes("does not exist") ||
        line.includes("classical evaluation enabled")
      ) {
        reportError(new Error(`Fairy-Stockfish NNUE initialization failed: ${line}`));
        return;
      }
      if (initializing && line === "readyok") {
        if (initializationPhase === "options") {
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
    engine.postMessage(`setoption name UCI_Variant value ${variant}`);
    engine.postMessage(`setoption name EvalFile value ${networkFilename}`);
    engine.postMessage("setoption name Use NNUE value true");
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
    void initialize(message.variant);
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
