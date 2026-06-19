#!/usr/bin/env node
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import process from "node:process";
import os from "node:os";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { Chess } from "chess.js";
import { StockfishPool } from "./lib/stockfish-pool.mjs";

const MASTER_LINE_PLIES = 8;
const MIN_MASTER_LINE_PLIES = 6;
const DEFAULT_SNAPSHOTS_PER_GAME = 4;
const DEFAULT_SNAPSHOT_MIN_PLY = 32;
const DEFAULT_SNAPSHOT_MAX_PLY = 96;
const DEFAULT_SNAPSHOT_MIN_GAP = 7;
const DEFAULT_MAX_ABS_STARTING_EVAL = 1.2;
const FIRST_MOVE_QUALITY_CAP_CP = 150;
const BLUNDER_CAP_CP = 200;
const DEFAULT_QUALITY_CHECK_PLIES = 6;
const DEFAULT_DIFFICULTY = 2000;
const DEFAULT_PHASE = "middlegame";
const DEFAULT_MASTER_TITLE = "Master";
const DEFAULT_POV = "both";
const DEFAULT_EVAL_DEPTH = 13;
const DEFAULT_EVAL_MOVETIME_MS = 250;
const DEFAULT_ENGINE_THREADS = 1;
const DEFAULT_ENGINE_HASH_MB = 64;

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token?.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      out[key] = true;
      continue;
    }
    out[key] = next;
    i += 1;
  }
  return out;
}

function normalizeName(name) {
  return (name || "").trim().replace(/\s+/g, " ");
}

function parseYearFromDate(dateValue) {
  const match = String(dateValue ?? "").match(/^(\d{4})/);
  if (!match?.[1]) return null;
  return Number(match[1]);
}

function parseSnapshotPlies(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  const plies = raw
    .split(",")
    .map((v) => Number(v.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

  if (!plies.length) {
    throw new Error(`Invalid --snapshot-plies "${value}". Use comma-separated positive integers.`);
  }

  return [...new Set(plies)].sort((a, b) => a - b);
}

function parsePositiveInt(value, flagName) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${flagName} "${value}". Use a positive integer.`);
  }
  return parsed;
}

function parseNonNegativeInt(value, flagName) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid ${flagName} "${value}". Use a non-negative integer.`);
  }
  return parsed;
}

function parsePositiveNumber(value, flagName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid ${flagName} "${value}". Use a positive number.`);
  }
  return parsed;
}

function parseCommandArgs(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return [];

  const tokens = raw.includes(",")
    ? raw.split(",")
    : raw.match(/(?:[^\s"]+|"[^"]*")+/g) ?? [];

  return tokens
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => token.replace(/^"(.*)"$/, "$1"));
}

function commandExistsOnPath(command) {
  const checker = process.platform === "win32" ? "where" : "which";
  const result = spawnSync(checker, [command], {
    stdio: "ignore",
    shell: false,
  });
  return result.status === 0;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function stableHash(value) {
  let hash = 2166136261;
  const source = String(value ?? "");
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function alignPlyForPov(ply, pov, minPly, maxPly) {
  if (pov === "both") return ply;
  const desiredParity = pov === "white" ? 0 : 1;
  if (ply % 2 === desiredParity) return ply;
  const down = ply - 1;
  if (down >= minPly && down % 2 === desiredParity) return down;
  const up = ply + 1;
  if (up <= maxPly && up % 2 === desiredParity) return up;
  return null;
}

function canPlaceWithGap(selected, candidate, minGap) {
  return selected.every((ply) => Math.abs(ply - candidate) >= minGap);
}

function pickNearestValidPly(target, minPly, maxPly, selected, minGap) {
  const span = maxPly - minPly;
  const rounded = clamp(Math.round(target), minPly, maxPly);

  for (let delta = 0; delta <= span; delta += 1) {
    const down = rounded - delta;
    if (down >= minPly && canPlaceWithGap(selected, down, minGap)) return down;
    const up = rounded + delta;
    if (up <= maxPly && canPlaceWithGap(selected, up, minGap)) return up;
  }
  return null;
}

function selectAdaptiveSnapshotPlies(totalPlies, options) {
  const {
    count,
    minPly,
    maxPly,
    minGap,
    pov,
    seed,
  } = options;

  const maxStartPly = totalPlies - MIN_MASTER_LINE_PLIES;
  if (maxStartPly <= 0) return [];

  const lower = Math.max(1, minPly);
  const upper = Math.min(maxPly, maxStartPly);
  if (upper < lower) return [];

  const selected = [];
  const spread = upper - lower;
  const safeCount = Math.max(1, count);
  const hashSeed = stableHash(seed);

  for (let i = 0; i < safeCount; i += 1) {
    const target = lower + ((spread + 1) * (i + 1)) / (safeCount + 1);
    const maxJitter = Math.min(3, Math.floor((spread + 1) / Math.max(2, safeCount * 2)));
    const jitterRange = maxJitter > 0 ? maxJitter * 2 + 1 : 1;
    const jitter = maxJitter > 0 ? (stableHash(`${hashSeed}|${i}`) % jitterRange) - maxJitter : 0;
    const candidate = pickNearestValidPly(target + jitter, lower, upper, selected, minGap);
    if (candidate === null) continue;

    const aligned = alignPlyForPov(candidate, pov, lower, upper);
    if (aligned === null || !canPlaceWithGap(selected, aligned, minGap)) continue;
    selected.push(aligned);
  }

  if (!selected.length) {
    const midpoint = alignPlyForPov(Math.floor((lower + upper) / 2), pov, lower, upper);
    return midpoint === null ? [] : [midpoint];
  }

  return [...new Set(selected)].sort((a, b) => a - b);
}

function cleanText(value) {
  const s = String(value ?? "").trim();
  return s.length ? s : null;
}

function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, "_");
}

function parseHeaders(gameText) {
  const headers = {};
  const headerRegex = /^\[([A-Za-z0-9_]+)\s+"(.*)"\]\s*$/gm;
  let match = headerRegex.exec(gameText);
  while (match) {
    const key = match[1];
    const value = match[2];
    if (key) headers[key] = value ?? "";
    match = headerRegex.exec(gameText);
  }
  return headers;
}

function extractMovetext(gameText) {
  return gameText
    .replace(/^\[[^\]]+\]\s*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitPgnGames(content) {
  return content
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}(?=\[Event\s+")/g)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
}

async function collectPgnFiles(inputPath) {
  const absoluteInput = path.resolve(inputPath);
  const stats = await fs.stat(absoluteInput);

  if (stats.isFile()) {
    if (path.extname(absoluteInput).toLowerCase() !== ".pgn") {
      throw new Error(`--pgn must point to a .pgn file or directory. Received: ${inputPath}`);
    }
    return [absoluteInput];
  }

  if (!stats.isDirectory()) {
    throw new Error(`--pgn path is neither file nor directory: ${inputPath}`);
  }

  const out = [];
  const stack = [absoluteInput];
  while (stack.length) {
    const dir = stack.pop();
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const resolved = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(resolved);
      } else if (entry.isFile() && path.extname(entry.name).toLowerCase() === ".pgn") {
        out.push(resolved);
      }
    }
  }

  return out.sort((a, b) => a.localeCompare(b));
}

function uciFromMove(move) {
  return `${move.from}${move.to}${move.promotion ?? ""}`;
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlNullableString(value) {
  if (value === null || value === undefined || value === "") return "NULL";
  return sqlString(value);
}

function sqlNumber(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "NULL";
  return String(value);
}

function sqlTextArray(values) {
  const unique = [...new Set(values.filter(Boolean))];
  const literals = unique.map((tag) => sqlString(tag));
  return `ARRAY[${literals.join(", ")}]::text[]`;
}

function sqlJsonb(value) {
  return `${sqlString(JSON.stringify(value))}::jsonb`;
}

async function writeToStream(stream, chunk) {
  if (stream.write(chunk)) return;
  await once(stream, "drain");
}

async function closeStream(stream) {
  await new Promise((resolve, reject) => {
    stream.once("error", reject);
    stream.end(resolve);
  });
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function buildOpeningName(headers) {
  const opening = cleanText(headers.Opening);
  const variation = cleanText(headers.Variation);
  if (opening && variation) return `${opening}: ${variation}`;
  return opening;
}

function buildTags({ white, black, eco, phase, event, opening, variation }) {
  const tags = [];
  if (white) tags.push(white.toLowerCase());
  if (black) tags.push(black.toLowerCase());
  if (eco) tags.push(eco.toLowerCase());
  if (phase) tags.push(phase.toLowerCase());
  if (event) {
    tags.push(event.toLowerCase());
    const eventSlug = slugify(event);
    if (eventSlug) tags.push(eventSlug);
  }
  if (opening) {
    tags.push(opening.toLowerCase());
    const openingSlug = slugify(opening);
    if (openingSlug) tags.push(openingSlug);
  }
  if (variation) {
    tags.push(variation.toLowerCase());
    const variationSlug = slugify(variation);
    if (variationSlug) tags.push(variationSlug);
  }
  if (opening && variation) {
    tags.push(`${opening}: ${variation}`.toLowerCase());
  }
  return [...new Set(tags)];
}

function validateMasterLine(baseFen, masterLine) {
  const chess = new Chess();
  chess.load(baseFen);
  for (const item of masterLine) {
    const move = chess.move({
      from: item.uci.slice(0, 2),
      to: item.uci.slice(2, 4),
      promotion: item.uci.length > 4 ? item.uci.slice(4, 5) : undefined,
    });
    if (!move) return false;
  }
  return true;
}

function whitePerspectiveCpFromResult(turn, scoreCp) {
  if (scoreCp === null) return null;
  return turn === "w" ? scoreCp : -scoreCp;
}

function moverPerspectiveCp(whitePerspectiveCp, moverColor) {
  if (whitePerspectiveCp === null) return null;
  return moverColor === "w" ? whitePerspectiveCp : -whitePerspectiveCp;
}

async function analyzeFenWithRetry(stockfish, fen, evalConfig, retries = 1) {
  let attempts = 0;
  while (attempts <= retries) {
    attempts += 1;
    const result = await stockfish.analyzeFen(fen, {
      depth: evalConfig.depth,
      movetimeMs: evalConfig.movetimeMs,
    });
    if (result.scoreCp !== null) return result;
  }
  return {
    scoreCp: null,
    bestMoveUci: null,
    isMate: false,
  };
}

async function evaluateMoveQualityCp({
  analyzeFenCached,
  beforeFen,
  playedMoveUci,
  bestMoveUci,
  moverColor,
}) {
  const beforeChess = new Chess();
  beforeChess.load(beforeFen);

  const playedChess = new Chess();
  playedChess.load(beforeFen);
  const playedMove = playedChess.move({
    from: playedMoveUci.slice(0, 2),
    to: playedMoveUci.slice(2, 4),
    promotion: playedMoveUci.length > 4 ? playedMoveUci.slice(4, 5) : undefined,
  });
  if (!playedMove) {
    return { ok: false, reason: "Played move failed to apply during quality check" };
  }

  const bestMove = beforeChess.move({
    from: bestMoveUci.slice(0, 2),
    to: bestMoveUci.slice(2, 4),
    promotion: bestMoveUci.length > 4 ? bestMoveUci.slice(4, 5) : undefined,
  });
  if (!bestMove) {
    return { ok: false, reason: "Engine best move failed to apply during quality check" };
  }

  const playedFen = playedChess.fen();
  const bestFen = beforeChess.fen();

  const playedAnalysis = await analyzeFenCached(playedFen);
  const bestAnalysis = await analyzeFenCached(bestFen);

  if (playedAnalysis.scoreCp === null || bestAnalysis.scoreCp === null) {
    return { ok: false, reason: "Stockfish eval unavailable during quality check" };
  }

  const playedTurn = playedChess.turn();
  const bestTurn = beforeChess.turn();
  const playedWhiteCp = whitePerspectiveCpFromResult(playedTurn, playedAnalysis.scoreCp);
  const bestWhiteCp = whitePerspectiveCpFromResult(bestTurn, bestAnalysis.scoreCp);
  const playedMoverCp = moverPerspectiveCp(playedWhiteCp, moverColor);
  const bestMoverCp = moverPerspectiveCp(bestWhiteCp, moverColor);

  if (playedMoverCp === null || bestMoverCp === null) {
    return { ok: false, reason: "Failed mover-perspective conversion during quality check" };
  }

  return {
    ok: true,
    lossCp: bestMoverCp - playedMoverCp,
  };
}

function rowToSqlTuple(row) {
  const values = [
    sqlString(row.fen),
    sqlNullableString(row.position_context),
    sqlNumber(row.starting_eval),
    sqlNumber(row.year),
    sqlNullableString(row.event),
    sqlNumber(row.difficulty),
    sqlTextArray(row.tags),
    sqlString(row.opponent_name),
    sqlString(row.master_name),
    sqlNullableString(row.master_title),
    sqlString(row.player_color),
    sqlString(row.phase),
    sqlNullableString(row.result),
    sqlNullableString(row.opening_eco),
    sqlNullableString(row.opening_name),
    sqlJsonb(row.master_line),
    sqlNullableString(row.full_game_pgn),
  ];
  return `  (${values.join(", ")})`;
}

function skipResult({ game, source, ply, reason }) {
  return {
    ok: false,
    skipped: {
      game,
      source,
      ...(ply ? { ply } : {}),
      reason,
    },
  };
}

async function processSnapshotCandidate(params) {
  const {
    gameNumber,
    gameEntry,
    headers,
    history,
    movetext,
    snapshotPly,
    positionContext,
    phase,
    pov,
    masterTitle,
    maxAbsStartingEval,
    qualityCheckPlies,
    analyzeFenCached,
  } = params;

  const skip = (reason) =>
    skipResult({
      game: gameNumber,
      source: gameEntry.source,
      ply: snapshotPly,
      reason,
    });

  const replay = new Chess();
  const movesUntilSnapshot = history.slice(0, snapshotPly);
  for (const move of movesUntilSnapshot) {
    const applied = replay.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    });
    if (!applied) {
      return skip("Failed applying snapshot moves");
    }
  }

  const fen = replay.fen();
  const fenValidator = new Chess();
  try {
    fenValidator.load(fen);
  } catch {
    return skip("Generated invalid FEN");
  }

  const turn = replay.turn();
  const playerColor = turn === "w" ? "white" : "black";
  if (pov !== "both" && playerColor !== pov) {
    return skip("Snapshot excluded by --pov filter");
  }

  const whiteName = normalizeName(headers.White || "");
  const blackName = normalizeName(headers.Black || "");
  const masterName = playerColor === "white" ? whiteName : blackName;
  const opponentName = playerColor === "white" ? blackName : whiteName;
  if (!masterName || !opponentName) {
    return skip("Missing player names in PGN headers");
  }

  const masterMoves = history.slice(snapshotPly, snapshotPly + MASTER_LINE_PLIES);
  if (masterMoves.length < MIN_MASTER_LINE_PLIES) {
    return skip("master_line shorter than 6 plies");
  }

  const masterLine = masterMoves.map((move, idx) => ({
    move_num: Math.floor(idx / 2) + 1,
    san: move.san,
    uci: uciFromMove(move),
    annotation: "",
  }));

  if (!validateMasterLine(fen, masterLine)) {
    return skip("master_line validation failed");
  }

  const snapshotAnalysis = await analyzeFenCached(fen);
  if (snapshotAnalysis.scoreCp === null) {
    return skip("Stockfish eval unavailable after retry");
  }
  if (snapshotAnalysis.isMate) {
    return skip("snapshot is forced mate");
  }

  const whitePerspectiveCp = whitePerspectiveCpFromResult(turn, snapshotAnalysis.scoreCp);
  if (whitePerspectiveCp === null) {
    return skip("Stockfish eval unavailable after retry");
  }

  const startingEvalUnroundedPawns = whitePerspectiveCp / 100;
  if (Math.abs(startingEvalUnroundedPawns) > maxAbsStartingEval) {
    return skip(`starting eval outside +/-${maxAbsStartingEval}`);
  }
  const startingEval = round1(startingEvalUnroundedPawns);

  const firstMasterMove = masterMoves[0];
  if (!firstMasterMove) {
    return skip("master_line shorter than 6 plies");
  }

  const firstMasterMoveUci = uciFromMove(firstMasterMove);
  if (snapshotAnalysis.bestMoveUci === null) {
    return skip("Stockfish best move unavailable at snapshot");
  }

  if (snapshotAnalysis.bestMoveUci !== firstMasterMoveUci) {
    const firstMoveQuality = await evaluateMoveQualityCp({
      analyzeFenCached,
      beforeFen: fen,
      playedMoveUci: firstMasterMoveUci,
      bestMoveUci: snapshotAnalysis.bestMoveUci,
      moverColor: turn,
    });

    if (!firstMoveQuality.ok) return skip(firstMoveQuality.reason);
    if (firstMoveQuality.lossCp > FIRST_MOVE_QUALITY_CAP_CP) {
      return skip(`first move quality worse than ${FIRST_MOVE_QUALITY_CAP_CP}cp`);
    }
  }

  const qualityBoard = new Chess();
  qualityBoard.load(fen);
  const pliesToCheck = Math.min(qualityCheckPlies, masterMoves.length);
  for (let i = 0; i < pliesToCheck; i += 1) {
    const move = masterMoves[i];
    const beforeFen = qualityBoard.fen();
    const moverColor = qualityBoard.turn();
    const beforeAnalysis = await analyzeFenCached(beforeFen);
    if (beforeAnalysis.bestMoveUci === null) {
      return skip(`blunder quality check unavailable at ply offset ${i + 1}`);
    }

    const moveUci = uciFromMove(move);
    const onePlyQuality = await evaluateMoveQualityCp({
      analyzeFenCached,
      beforeFen,
      playedMoveUci: moveUci,
      bestMoveUci: beforeAnalysis.bestMoveUci,
      moverColor,
    });
    if (!onePlyQuality.ok) return skip(onePlyQuality.reason);
    if (onePlyQuality.lossCp > BLUNDER_CAP_CP) {
      return skip(`blunder >200cp at ply offset ${i + 1}`);
    }

    const applied = qualityBoard.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion ?? undefined,
    });
    if (!applied) {
      return skip("Failed applying quality-check move");
    }
  }

  const opening = cleanText(headers.Opening);
  const variation = cleanText(headers.Variation);
  const openingName = buildOpeningName(headers);
  const eco = cleanText(headers.ECO);
  const event = cleanText(headers.Event);
  const result = cleanText(headers.Result);
  const year = parseYearFromDate(headers.Date);
  const tags = buildTags({
    white: whiteName,
    black: blackName,
    eco,
    phase,
    event,
    opening,
    variation,
  });

  const row = {
    fen,
    position_context: positionContext,
    starting_eval: startingEval,
    year,
    event,
    difficulty: DEFAULT_DIFFICULTY,
    tags,
    opponent_name: opponentName,
    master_name: masterName,
    master_title: masterTitle,
    player_color: playerColor,
    phase,
    result,
    opening_eco: eco,
    opening_name: openingName,
    master_line: masterLine,
    full_game_pgn: movetext,
  };

  return {
    ok: true,
    game: gameNumber,
    source: gameEntry.source,
    ply: snapshotPly,
    rowKey: `${fen}|${playerColor}`,
    row,
  };
}

function usage() {
  return [
    "Usage:",
    "  node scripts/generate-positions-from-pgn.mjs --pgn data/morphy.pgn --out data/morphy_positions.sql",
    "  node scripts/generate-positions-from-pgn.mjs --pgn C:/Users/yigit/pgn_collection --out data/pgn_collection_positions.sql",
    "  node scripts/generate-positions-from-pgn.mjs --pgn C:/Users/yigit/pgn_collection --out data/pgn_collection_native.sql --stockfish-bin C:/tools/stockfish/stockfish.exe --stockfish-threads 8 --stockfish-hash-mb 512",
    "  node scripts/generate-positions-from-pgn.mjs --pgn data/morphy.pgn --out data/morphy_positions_black.sql --pov black --snapshot-plies 21,29,37",
    "",
    "Optional flags:",
    "  --context \"text\"",
    "  --phase middlegame",
    "  --master-title Master",
    "  --pov both|white|black",
    "  --stockfish-bin C:/path/to/stockfish(.exe)",
    "  --stockfish-args \"--flag,value\" (optional extra process args)",
    "  --stockfish-threads 8",
    "  --stockfish-hash-mb 512",
    "  --engine-concurrency 4",
    "  --engine-restart-every 0 (0 disables periodic worker recycle)",
    "  --game-batch-size 64",
    "  --eval-depth 13",
    "  --eval-movetime-ms 250",
    "  --quality-check-plies 6",
    "  --snapshot-plies 20,21,28,29,36,37 (explicit override)",
    "  --snapshots-per-game 4",
    "  --snapshot-min-ply 32",
    "  --snapshot-max-ply 96",
    "  --snapshot-min-gap 7",
    "  --max-abs-starting-eval 1.2",
    "  --max-games 5",
  ].join("\n");
}

function resolveStockfishCommand(options = {}) {
  const customBin = String(options.stockfishBin ?? "").trim();
  const customArgs = Array.isArray(options.stockfishArgs) ? options.stockfishArgs : [];
  if (customBin) {
    const includesPath = /[\\/]/.test(customBin) || customBin.includes(":");
    const resolvedCustom = includesPath ? path.resolve(customBin) : customBin;
    if (includesPath && !fsSync.existsSync(resolvedCustom)) {
      throw new Error(`--stockfish-bin path does not exist: ${customBin}`);
    }
    return {
      command: resolvedCustom,
      args: customArgs,
      source: "custom",
    };
  }

  const nativeCommandCandidates =
    process.platform === "win32" ? ["stockfish.exe", "stockfish"] : ["stockfish"];
  for (const candidate of nativeCommandCandidates) {
    if (commandExistsOnPath(candidate)) {
      return {
        command: candidate,
        args: customArgs,
        source: "native-path",
      };
    }
  }

  const asmEntry = path.resolve(
    "node_modules",
    "stockfish",
    "src",
    "stockfish-17.1-asm-341ff22.js",
  );
  if (fsSync.existsSync(asmEntry)) {
    return {
      command: process.execPath,
      args: [asmEntry],
      source: "asmjs",
    };
  }
  const isWindows = process.platform === "win32";
  const binCandidate = path.resolve(
    "node_modules",
    ".bin",
    isWindows ? "stockfishjs.cmd" : "stockfishjs",
  );
  if (fsSync.existsSync(binCandidate)) {
    return {
      command: binCandidate,
      args: [],
      source: "stockfishjs-bin",
    };
  }
  return {
    command: "stockfishjs",
    args: [],
    source: "stockfishjs-path",
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const pgnPath = args.pgn;
  const outPath = args.out;
  const positionContext = String(args.context ?? "");
  const phase = String(args.phase ?? DEFAULT_PHASE).toLowerCase();
  const masterTitle = String(args["master-title"] ?? DEFAULT_MASTER_TITLE);
  const pov = String(args.pov ?? DEFAULT_POV).toLowerCase();
  const explicitSnapshotPlies = parseSnapshotPlies(args["snapshot-plies"]);
  const snapshotsPerGame = args["snapshots-per-game"]
    ? parsePositiveInt(args["snapshots-per-game"], "--snapshots-per-game")
    : DEFAULT_SNAPSHOTS_PER_GAME;
  const snapshotMinPly = args["snapshot-min-ply"]
    ? parsePositiveInt(args["snapshot-min-ply"], "--snapshot-min-ply")
    : DEFAULT_SNAPSHOT_MIN_PLY;
  const snapshotMaxPly = args["snapshot-max-ply"]
    ? parsePositiveInt(args["snapshot-max-ply"], "--snapshot-max-ply")
    : DEFAULT_SNAPSHOT_MAX_PLY;
  const snapshotMinGap = args["snapshot-min-gap"]
    ? parsePositiveInt(args["snapshot-min-gap"], "--snapshot-min-gap")
    : DEFAULT_SNAPSHOT_MIN_GAP;
  const maxAbsStartingEval = args["max-abs-starting-eval"]
    ? parsePositiveNumber(args["max-abs-starting-eval"], "--max-abs-starting-eval")
    : DEFAULT_MAX_ABS_STARTING_EVAL;
  const evalDepth = args["eval-depth"]
    ? parsePositiveInt(args["eval-depth"], "--eval-depth")
    : DEFAULT_EVAL_DEPTH;
  const evalMovetimeMs = args["eval-movetime-ms"]
    ? parsePositiveInt(args["eval-movetime-ms"], "--eval-movetime-ms")
    : DEFAULT_EVAL_MOVETIME_MS;
  const qualityCheckPlies = args["quality-check-plies"]
    ? parsePositiveInt(args["quality-check-plies"], "--quality-check-plies")
    : DEFAULT_QUALITY_CHECK_PLIES;
  const stockfishThreads = args["stockfish-threads"]
    ? parsePositiveInt(args["stockfish-threads"], "--stockfish-threads")
    : DEFAULT_ENGINE_THREADS;
  const stockfishHashMb = args["stockfish-hash-mb"]
    ? parsePositiveInt(args["stockfish-hash-mb"], "--stockfish-hash-mb")
    : DEFAULT_ENGINE_HASH_MB;
  const cpuCount = Array.isArray(os.cpus()) ? os.cpus().length : 1;
  const engineConcurrency = args["engine-concurrency"]
    ? parsePositiveInt(args["engine-concurrency"], "--engine-concurrency")
    : Math.max(1, Math.min(4, cpuCount));
  const engineRestartEvery = args["engine-restart-every"]
    ? parseNonNegativeInt(args["engine-restart-every"], "--engine-restart-every")
    : 0;
  const gameBatchSize = args["game-batch-size"]
    ? parsePositiveInt(args["game-batch-size"], "--game-batch-size")
    : Math.max(32, engineConcurrency * 8);
  const stockfishBin = args["stockfish-bin"] ? String(args["stockfish-bin"]) : "";
  const stockfishArgs = parseCommandArgs(args["stockfish-args"]);
  const maxGames = args["max-games"] ? Number(args["max-games"]) : null;

  if (!pgnPath || !outPath) {
    console.error(usage());
    process.exit(1);
  }

  if (!["opening", "middlegame", "endgame"].includes(phase)) {
    throw new Error(`Invalid --phase "${phase}". Use opening|middlegame|endgame.`);
  }

  if (!["both", "white", "black"].includes(pov)) {
    throw new Error(`Invalid --pov "${pov}". Use both|white|black.`);
  }

  if (snapshotMaxPly < snapshotMinPly) {
    throw new Error("--snapshot-max-ply must be greater than or equal to --snapshot-min-ply.");
  }

  const absoluteOut = path.resolve(outPath);
  const pgnFiles = await collectPgnFiles(pgnPath);
  if (!pgnFiles.length) {
    throw new Error(`No .pgn files found under: ${pgnPath}`);
  }
  const games = [];
  for (const pgnFile of pgnFiles) {
    const pgnContent = await fs.readFile(pgnFile, "utf8");
    const fileGames = splitPgnGames(pgnContent);
    for (const gameText of fileGames) {
      games.push({
        text: gameText,
        source: path.relative(process.cwd(), pgnFile).replace(/\\/g, "/"),
      });
    }
  }

  const stockfishCmd = resolveStockfishCommand({
    stockfishBin,
    stockfishArgs,
  });
  const stockfishPool = new StockfishPool({
    command: stockfishCmd.command,
    args: stockfishCmd.args,
    size: engineConcurrency,
    restartEvery: engineRestartEvery,
    runnerOptions: {
      threads: stockfishThreads,
      hashMb: stockfishHashMb,
    },
  });
  await stockfishPool.init();
  process.stdout.write(
    [
      `[engine] source=${stockfishCmd.source}`,
      `[engine] command=${stockfishCmd.command}${stockfishCmd.args.length ? ` ${stockfishCmd.args.join(" ")}` : ""}`,
      `[engine] threads=${stockfishThreads} hashMb=${stockfishHashMb} workers=${engineConcurrency} restartEvery=${engineRestartEvery || "disabled"}`,
      `[engine] evalDepth=${evalDepth} evalMovetimeMs=${evalMovetimeMs} qualityCheckPlies=${qualityCheckPlies}`,
      "",
    ].join("\n"),
  );
  const analysisCache = new Map();
  const analysisInFlight = new Map();
  const evalConfig = {
    depth: evalDepth,
    movetimeMs: evalMovetimeMs,
  };
  const analyzeFenCached = async (fen) => {
    if (analysisCache.has(fen)) return analysisCache.get(fen);
    if (analysisInFlight.has(fen)) return analysisInFlight.get(fen);
    const inFlight = analyzeFenWithRetry(stockfishPool, fen, evalConfig, 1)
      .then((result) => {
        analysisCache.set(fen, result);
        return result;
      })
      .finally(() => {
        analysisInFlight.delete(fen);
      });
    analysisInFlight.set(fen, inFlight);
    return inFlight;
  };
  const gamesToProcess = maxGames ? games.slice(0, maxGames) : games;
  const totalGames = gamesToProcess.length;
  const uniqueRowKeys = new Set();
  const skipped = [];
  const outputStream = fsSync.createWriteStream(absoluteOut, { encoding: "utf8" });
  let streamClosed = false;
  let wroteAnyRow = false;
  let generatedRows = 0;

  const columns = [
    "fen",
    "position_context",
    "starting_eval",
    "year",
    "event",
    "difficulty",
    "tags",
    "opponent_name",
    "master_name",
    "master_title",
    "player_color",
    "phase",
    "result",
    "opening_eco",
    "opening_name",
    "master_line",
    "full_game_pgn",
  ];

  await writeToStream(
    outputStream,
    [
      "-- Auto-generated by scripts/generate-positions-from-pgn.mjs",
      `-- Source input: ${pgnPath}`,
      `-- Source PGN files: ${pgnFiles.length}`,
      `-- Engine source: ${stockfishCmd.source}`,
      `-- Engine command: ${stockfishCmd.command}${stockfishCmd.args.length ? ` ${stockfishCmd.args.join(" ")}` : ""}`,
      `-- Engine threads/hashMb: ${stockfishThreads}/${stockfishHashMb}`,
      `-- Engine workers/restartEvery: ${engineConcurrency}/${engineRestartEvery || "disabled"}`,
      `-- Eval depth/movetimeMs: ${evalDepth}/${evalMovetimeMs}`,
      `-- Quality check plies: ${qualityCheckPlies}`,
      `-- Max abs starting eval: ${maxAbsStartingEval}`,
      "",
      "INSERT INTO public.positions (",
      `  ${columns.join(",\n  ")}`,
      ") VALUES",
    ].join("\n"),
  );

  try {
    try {
      for (let batchStart = 0; batchStart < totalGames; batchStart += gameBatchSize) {
        const batch = gamesToProcess.slice(batchStart, batchStart + gameBatchSize);
        const snapshotTasks = [];

      for (let i = 0; i < batch.length; i += 1) {
        const gameEntry = batch[i];
        if (!gameEntry) continue;
        const gameNumber = batchStart + i + 1;
        const gameText = gameEntry.text;
        const headers = parseHeaders(gameText);
        const movetext = extractMovetext(gameText);
        const chess = new Chess();

        try {
          chess.loadPgn(gameText);
        } catch (error) {
          skipped.push({
            game: gameNumber,
            source: gameEntry.source,
            reason: `PGN parse failed: ${error instanceof Error ? error.message : String(error)}`,
          });
          continue;
        }

        const history = chess.history({ verbose: true });
        const totalPlies = history.length;
        const maxStartPly = totalPlies - MIN_MASTER_LINE_PLIES;
        const snapshots = explicitSnapshotPlies
          ? explicitSnapshotPlies.filter((ply) => ply <= maxStartPly)
          : selectAdaptiveSnapshotPlies(totalPlies, {
              count: snapshotsPerGame,
              minPly: snapshotMinPly,
              maxPly: snapshotMaxPly,
              minGap: snapshotMinGap,
              pov,
              seed: `${gameNumber}|${headers.White ?? ""}|${headers.Black ?? ""}|${headers.Event ?? ""}|${headers.Date ?? ""}`,
            });

        if (!snapshots.length) {
          skipped.push({
            game: gameNumber,
            source: gameEntry.source,
            reason: `No valid snapshot plies for game length (${totalPlies})`,
          });
          continue;
        }

        for (const snapshotPly of snapshots) {
          snapshotTasks.push(
            processSnapshotCandidate({
              gameNumber,
              gameEntry,
              headers,
              history,
              movetext,
              snapshotPly,
              positionContext,
              phase,
              pov,
              masterTitle,
              maxAbsStartingEval,
              qualityCheckPlies,
              analyzeFenCached,
            }),
          );
        }
      }

      if (snapshotTasks.length > 0) {
        const batchResults = await Promise.all(snapshotTasks);
        for (const result of batchResults) {
          if (!result.ok) {
            skipped.push(result.skipped);
            continue;
          }

          if (uniqueRowKeys.has(result.rowKey)) {
            skipped.push({
              game: result.game,
              source: result.source,
              ply: result.ply,
              reason: "Duplicate FEN/player_color in generation batch",
            });
            continue;
          }
          uniqueRowKeys.add(result.rowKey);
          const rowSql = rowToSqlTuple(result.row);
          if (!wroteAnyRow) {
            await writeToStream(outputStream, `\n${rowSql}`);
            wroteAnyRow = true;
          } else {
            await writeToStream(outputStream, `,\n${rowSql}`);
          }
          generatedRows += 1;
        }
      }

        process.stdout.write(
          `[progress] games ${Math.min(batchStart + batch.length, totalGames)}/${totalGames}, rows=${generatedRows}, skipped=${skipped.length}\n`,
        );
      }
    } finally {
      await stockfishPool.close();
    }
    if (!wroteAnyRow) {
      await closeStream(outputStream);
      streamClosed = true;
      await fs.unlink(absoluteOut).catch(() => undefined);
      throw new Error(
        `No rows generated. Skipped ${skipped.length} snapshot(s).\n` +
          skipped.map((s) => JSON.stringify(s)).join("\n"),
      );
    }

    await writeToStream(outputStream, "\n;\n");
    await closeStream(outputStream);
    streamClosed = true;
  } finally {
    if (!streamClosed) {
      try {
        await closeStream(outputStream);
      } catch {
        outputStream.destroy();
      }
    }
  }

  process.stdout.write(
    [
      `Wrote SQL: ${outPath}`,
      `Generated rows: ${generatedRows}`,
      `Skipped snapshots: ${skipped.length}`,
      ...(skipped.length
        ? ["Skip details:", ...skipped.slice(0, 30).map((s) => `  - ${JSON.stringify(s)}`)]
        : []),
      "",
    ].join("\n"),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
