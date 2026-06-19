import { spawn } from "node:child_process";
import readline from "node:readline";

function mateToPseudoCp(mateIn) {
  const sign = mateIn >= 0 ? 1 : -1;
  const distance = Math.max(1, Math.min(64, Math.abs(Math.trunc(mateIn))));
  const magnitude = Math.max(1200, Math.min(2800, 2800 - (distance - 1) * 70));
  return sign * magnitude;
}

function parseScoreInfo(line) {
  const cpMatch = line.match(/score cp (-?\d+)/);
  if (cpMatch?.[1]) {
    return {
      scoreCp: Number(cpMatch[1]),
      isMate: false,
    };
  }
  const mateMatch = line.match(/score mate (-?\d+)/);
  if (mateMatch?.[1]) {
    const mate = Number(mateMatch[1]);
    return {
      scoreCp: mateToPseudoCp(mate),
      isMate: true,
    };
  }
  return null;
}

export class StockfishRunner {
  constructor(command = "stockfishjs", args = [], options = {}) {
    this.command = command;
    this.args = args;
    this.options = {
      threads: Number.isInteger(options.threads) && options.threads > 0 ? options.threads : 1,
      hashMb: Number.isInteger(options.hashMb) && options.hashMb > 0 ? options.hashMb : 64,
    };
    this.proc = null;
    this.queue = Promise.resolve();
    this.ready = false;
    this.current = null;
  }

  async init() {
    if (this.proc) return;

    this.proc = spawn(this.command, this.args, {
      stdio: ["pipe", "pipe", "pipe"],
      shell: false,
    });

    this.proc.on("error", (err) => {
      if (this.current) {
        this.current.reject(err);
        this.current = null;
      }
    });

    const stdoutRl = readline.createInterface({ input: this.proc.stdout });
    stdoutRl.on("line", (line) => this.handleLine(line.trim()));

    const stderrRl = readline.createInterface({ input: this.proc.stderr });
    stderrRl.on("line", (line) => {
      // Keep stderr visible for debugging while continuing execution.
      if (line.trim()) {
        process.stderr.write(`[stockfish] ${line}\n`);
      }
    });

    await this.enqueue(async () => {
      await this.sendAndWait("uci", "uciok", 8000);
      await this.sendAndWait("isready", "readyok", 8000);
      this.write(`setoption name Threads value ${this.options.threads}`);
      this.write(`setoption name Hash value ${this.options.hashMb}`);
      await this.sendAndWait("isready", "readyok", 8000);
      this.ready = true;
    });
  }

  handleLine(line) {
    const task = this.current;
    if (!task) return;

    const scoreInfo = parseScoreInfo(line);
    if (scoreInfo !== null) {
      task.latestScoreCp = scoreInfo.scoreCp;
      task.latestIsMate = scoreInfo.isMate;
    }

    if (task.expectLine && line === task.expectLine) {
      this.clearCurrentTask();
      task.resolve(line);
      return;
    }

    if (task.expectBestMove && line.startsWith("bestmove ")) {
      const parts = line.split(/\s+/);
      const bestMoveUci = parts[1] && parts[1] !== "(none)" ? parts[1] : null;
      this.clearCurrentTask();
      task.resolve({
        bestMoveUci,
        scoreCp: task.latestScoreCp,
        isMate: Boolean(task.latestIsMate),
      });
    }
  }

  write(command) {
    if (!this.proc?.stdin) throw new Error("Stockfish process is not available");
    this.proc.stdin.write(`${command}\n`);
  }

  clearCurrentTask() {
    if (!this.current) return;
    clearTimeout(this.current.timeoutId);
    this.current = null;
  }

  sendAndWait(command, expectLine, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.clearCurrentTask();
        reject(new Error(`Stockfish timeout waiting for ${expectLine}`));
      }, timeoutMs);

      this.current = {
        expectLine,
        expectBestMove: false,
        latestScoreCp: null,
        latestIsMate: false,
        timeoutId,
        resolve,
        reject,
      };

      this.write(command);
    });
  }

  enqueue(fn) {
    const next = this.queue.then(fn);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async analyzeFen(fen, { depth = 18, movetimeMs = 1200 } = {}) {
    if (!this.ready) {
      await this.init();
    }

    return this.enqueue(
      () =>
        new Promise((resolve, reject) => {
          const timeoutMs = Math.max(8000, movetimeMs * 4 + 4000);
          const timeoutId = setTimeout(() => {
            try {
              this.write("stop");
            } catch {
              // ignore write failures during shutdown
            }
            this.clearCurrentTask();
            resolve({ bestMoveUci: null, scoreCp: null, isMate: false });
          }, timeoutMs);

          this.current = {
            expectLine: null,
            expectBestMove: true,
            latestScoreCp: null,
            latestIsMate: false,
            timeoutId,
            resolve,
            reject,
          };

          this.write(`position fen ${fen}`);
          this.write(`go depth ${depth} movetime ${movetimeMs}`);
        }),
    );
  }

  async close() {
    if (!this.proc) return;
    try {
      this.write("quit");
    } catch {
      // ignore
    }
    this.proc.kill();
    this.proc = null;
    this.ready = false;
  }
}
