"use client";

import type {
  TestCaseResult,
  WorkerRequest,
  WorkerResponse,
} from "./pyodide-worker";

export type { TestCaseResult };

export interface RunTestsRequest {
  code: string;
  entry: string;
  tests: { args: unknown[]; expected: unknown }[];
  runAst?: boolean;
  /** Per-run timeout; on expiry the worker is terminated and respawned. */
  timeoutMs?: number;
}

export interface RunTestsResult {
  results: TestCaseResult[];
  astFindings: string[];
  stdout: string;
  timedOut: boolean;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 5000;

class PyodideRunner {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (r: WorkerResponse) => void; timer: ReturnType<typeof setTimeout> }
  >();

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./pyodide-worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const entry = this.pending.get(event.data.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      this.pending.delete(event.data.id);
      entry.resolve(event.data);
    };
    worker.onerror = () => {
      // Drop all pending requests; callers see a rejected promise via timeout path.
      this.respawn();
    };
    this.worker = worker;
    return worker;
  }

  private respawn(): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.resolve({
        id: -1,
        results: [],
        astFindings: [],
        stdout: "",
        error: "Pyodide worker terminated",
      });
    }
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
  }

  async run(req: RunTestsRequest): Promise<RunTestsResult> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    const payload: WorkerRequest = {
      id,
      code: req.code,
      entry: req.entry,
      tests: req.tests,
      runAst: req.runAst ?? true,
    };

    const response = await new Promise<WorkerResponse>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        // Infinite loop / hang: kill the worker, spawn fresh for next run.
        this.respawn();
        resolve({
          id,
          results: [],
          astFindings: [],
          stdout: "",
          error: `Timed out after ${timeoutMs}ms (possible infinite loop)`,
        });
      }, timeoutMs);
      this.pending.set(id, { resolve, timer });
      worker.postMessage(payload);
    });

    const timedOut = response.error?.startsWith("Timed out") ?? false;
    return {
      results: response.results,
      astFindings: response.astFindings,
      stdout: response.stdout,
      timedOut,
      error: response.error,
    };
  }
}

/** Client-side singleton — one Pyodide instance per page. */
export const pyodideRunner = new PyodideRunner();
