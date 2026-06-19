import os from "node:os";
import { StockfishRunner } from "./stockfish-runner.mjs";

function defaultConcurrency() {
  const cpuCount = Array.isArray(os.cpus()) ? os.cpus().length : 1;
  return Math.max(1, Math.min(8, cpuCount));
}

export class StockfishPool {
  constructor(config = {}) {
    this.command = config.command ?? "stockfishjs";
    this.args = Array.isArray(config.args) ? config.args : [];
    this.runnerOptions = config.runnerOptions ?? {};
    this.size =
      Number.isInteger(config.size) && config.size > 0
        ? config.size
        : defaultConcurrency();
    this.restartEvery =
      Number.isInteger(config.restartEvery) && config.restartEvery > 0
        ? config.restartEvery
        : 0;

    this.workers = [];
    this.queue = [];
    this.closed = false;
  }

  async init() {
    if (this.closed) {
      throw new Error("Cannot init a closed StockfishPool.");
    }
    if (this.workers.length) return;

    for (let i = 0; i < this.size; i += 1) {
      const runner = new StockfishRunner(this.command, this.args, this.runnerOptions);
      await runner.init();
      this.workers.push({
        id: i,
        runner,
        busy: false,
        completedJobs: 0,
      });
    }
  }

  async recreateWorker(slot) {
    try {
      await slot.runner.close();
    } catch {
      // ignore close failures; recreate regardless
    }
    const runner = new StockfishRunner(this.command, this.args, this.runnerOptions);
    await runner.init();
    slot.runner = runner;
    slot.completedJobs = 0;
  }

  dispatch() {
    if (this.closed) return;
    if (!this.queue.length) return;

    const available = this.workers.find((worker) => !worker.busy);
    if (!available) return;

    const task = this.queue.shift();
    if (!task) return;
    available.busy = true;

    const run = async () => {
      let didRetryAfterRestart = false;
      const execute = async () => {
        try {
          return await available.runner.analyzeFen(task.fen, task.options);
        } catch (error) {
          if (didRetryAfterRestart) throw error;
          didRetryAfterRestart = true;
          await this.recreateWorker(available);
          return execute();
        }
      };

      try {
        const result = await execute();
        task.resolve(result);
      } catch (error) {
        task.reject(error);
      } finally {
        available.completedJobs += 1;
        if (
          this.restartEvery > 0 &&
          available.completedJobs >= this.restartEvery
        ) {
          try {
            await this.recreateWorker(available);
          } catch {
            // if restart fails, next task retry path will recover
          }
        }
        available.busy = false;
        this.dispatch();
      }
    };

    void run();
    this.dispatch();
  }

  analyzeFen(fen, options = {}) {
    if (this.closed) {
      return Promise.reject(new Error("StockfishPool is closed."));
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ fen, options, resolve, reject });
      this.dispatch();
    });
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    const pending = this.queue.splice(0);
    pending.forEach((task) => task.reject(new Error("StockfishPool closed.")));
    await Promise.all(
      this.workers.map(async (worker) => {
        try {
          await worker.runner.close();
        } catch {
          // ignore close failures
        }
      }),
    );
    this.workers = [];
  }
}
