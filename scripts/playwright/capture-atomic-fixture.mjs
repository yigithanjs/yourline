import { randomInt } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import createFfishModule from "ffish-es6";
import { request } from "playwright";

const player = process.env.ATOMIC_PLAYER?.trim();
if (!player) {
  throw new Error("Set ATOMIC_PLAYER to one public Lichess Atomic username.");
}

function splitPgnBatch(value) {
  const games = [];
  const current = [];
  for (const line of value.replace(/\r\n/g, "\n").split("\n")) {
    if (line.startsWith("[Event ") && current.length > 0) {
      games.push(current.join("\n").trim());
      current.length = 0;
    }
    current.push(line);
  }
  const finalGame = current.join("\n").trim();
  if (finalGame) games.push(finalGame);
  return games;
}

function readHeaders(pgn) {
  return Object.fromEntries(
    [...pgn.matchAll(/^\[([^\s]+)\s+"(.*)"\]$/gm)].map((match) => [match[1], match[2]]),
  );
}

function sanitizeAtomicFixture(pgn) {
  return pgn
    .replace(/^\[Site ".*"\]$/m, '[Site "https://lichess.org"]')
    .replace(/^\[White ".*"\]$/m, '[White "AtomicFixtureWhite"]')
    .replace(/^\[Black ".*"\]$/m, '[Black "AtomicFixtureBlack"]')
    .replace(/^\[GameId ".*"\]\s*$/m, "");
}

const api = await request.newContext({
  extraHTTPHeaders: {
    Accept: "application/x-chess-pgn",
    "User-Agent": "yourline Atomic Rating Sparring Spike",
  },
});
const ffishWasm = await readFile(path.join(process.cwd(), "node_modules", "ffish-es6", "ffish.wasm"));
const ffish = await createFfishModule({ wasmBinary: ffishWasm });

function canReplayAtomicPgn(pgn) {
  const movesSan = pgn
    .replace(/^\[[^\]]+\]\s*$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/;[^\n]*/g, " ")
    .replace(/\$\d+/g, " ")
    .replace(/\d+\.(?:\.\.)?/g, " ")
    .split(/\s+/)
    .filter((token) => token && !["1-0", "0-1", "1/2-1/2", "*"].includes(token));
  if (movesSan.length < 45) return false;
  const normalizeSan = (value) => value.replace(/0/g, "O").replace(/[+#]+$/g, "");
  const board = new ffish.Board("atomic");
  try {
    for (const sanMove of movesSan) {
      const legalUci = board.legalMoves().split(/\s+/).filter(Boolean);
      const legalSan = board.legalMovesSan().split(/\s+/).filter(Boolean);
      const index = legalSan.findIndex(
        (candidate) => normalizeSan(candidate) === normalizeSan(sanMove),
      );
      const moveUci = legalUci[index];
      if (!moveUci || !board.push(moveUci)) return false;
    }
    return true;
  } finally {
    board.delete();
  }
}

try {
  const response = await api.get(
    `https://lichess.org/api/games/user/${encodeURIComponent(player)}`,
    {
      params: {
        clocks: "false",
        evals: "false",
        finished: "true",
        max: "20",
        moves: "true",
        ongoing: "false",
        opening: "false",
        perfType: "atomic",
        rated: "true",
        sort: "dateDesc",
        tags: "true",
      },
    },
  );
  if (!response.ok()) {
    throw new Error(`Lichess returned ${response.status()} for ${player}.`);
  }

  const candidates = splitPgnBatch(await response.text()).filter((pgn) => {
    const headers = readHeaders(pgn);
    const playerIsWinner =
      (headers.Result === "1-0" && headers.White?.toLowerCase() === player.toLowerCase()) ||
      (headers.Result === "0-1" && headers.Black?.toLowerCase() === player.toLowerCase());
    return (
      headers.Variant?.toLowerCase() === "atomic" &&
      playerIsWinner &&
      canReplayAtomicPgn(pgn)
    );
  });
  if (candidates.length === 0) {
    throw new Error(`No suitable Atomic games found for ${player}.`);
  }

  const pgn = candidates[randomInt(candidates.length)];
  const headers = readHeaders(pgn);
  const sanitizedPgn = sanitizeAtomicFixture(pgn);
  const fixtureDir = path.join(process.cwd(), "tests", "fixtures");
  await mkdir(fixtureDir, { recursive: true });
  await writeFile(
    path.join(fixtureDir, "rating-sparring-atomic.pgn"),
    `${sanitizedPgn.trim()}\n`,
    "utf8",
  );
  await writeFile(
    path.join(fixtureDir, "rating-sparring-atomic.json"),
    `${JSON.stringify(
      {
        black: "AtomicFixtureBlack",
        blackRating: Number(headers.BlackElo) || null,
        gameUrl: null,
        result: headers.Result ?? null,
        variant: headers.Variant ?? null,
        white: "AtomicFixtureWhite",
        whiteRating: Number(headers.WhiteElo) || null,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  console.log(`Captured Atomic fixture: ${headers.White} vs ${headers.Black}`);
} finally {
  await api.dispose();
}
