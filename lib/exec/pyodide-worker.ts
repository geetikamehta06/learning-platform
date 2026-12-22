/// <reference lib="webworker" />
import { loadPyodide, type PyodideInterface } from "pyodide";
import { AST_CHECK_SRC } from "./ast-check.src";

export interface WorkerTest {
  args: unknown[];
  expected: unknown;
}

export interface WorkerRequest {
  id: number;
  code: string;
  entry: string;
  tests: WorkerTest[];
  runAst: boolean;
}

export interface TestCaseResult {
  args: unknown[];
  passed: boolean;
  actual?: unknown;
  error?: string;
}

export interface WorkerResponse {
  id: number;
  results: TestCaseResult[];
  astFindings: string[];
  stdout: string;
  error?: string;
}

const indexURL =
  process.env.NEXT_PUBLIC_PYODIDE_INDEX_URL ??
  "https://cdn.jsdelivr.net/pyodide/v0.28.0/full/";

let pyodidePromise: Promise<PyodideInterface> | null = null;

function getPyodide(): Promise<PyodideInterface> {
  if (!pyodidePromise) {
    pyodidePromise = loadPyodide({ indexURL });
  }
  return pyodidePromise;
}

const RUNNER_SRC = `
import json

def _run(code, entry, tests):
    import io, contextlib
    ns = {}
    stdout = io.StringIO()
    results = []
    try:
        with contextlib.redirect_stdout(stdout):
            exec(compile(code, "<user>", "exec"), ns)
    except Exception as exc:
        return json.dumps({
            "results": [],
            "stdout": stdout.getvalue(),
            "error": f"{type(exc).__name__}: {exc}",
        })
    fn = ns.get(entry)
    if not callable(fn):
        return json.dumps({
            "results": [],
            "stdout": stdout.getvalue(),
            "error": f"Entry function '{entry}' not found — define def {entry}(...)",
        })
    for t in tests:
        args = t["args"]
        expected = t["expected"]
        try:
            with contextlib.redirect_stdout(stdout):
                actual = fn(*args)
            results.append({
                "args": args,
                "passed": actual == expected,
                "actual": actual,
            })
        except Exception as exc:
            results.append({
                "args": args,
                "passed": False,
                "error": f"{type(exc).__name__}: {exc}",
            })
    return json.dumps({"results": results, "stdout": stdout.getvalue(), "error": None})
`;

async function handle(req: WorkerRequest): Promise<WorkerResponse> {
  const py = await getPyodide();

  py.globals.set("__user_code", req.code);
  py.globals.set("__entry", req.entry);
  py.globals.set("__tests", JSON.stringify(req.tests));
  py.globals.set("__run_ast", req.runAst);

  py.runPython(RUNNER_SRC);
  const raw = py.runPython(
    `_run(__user_code, __entry, json.loads(__tests))`,
  ) as string;
  const parsed = JSON.parse(raw) as {
    results: TestCaseResult[];
    stdout: string;
    error?: string;
  };

  let astFindings: string[] = [];
  if (req.runAst) {
    py.globals.set("__src", req.code);
    try {
      const findingsRaw = py.runPython(AST_CHECK_SRC) as string;
      astFindings = JSON.parse(findingsRaw) as string[];
    } catch {
      astFindings = [];
    }
  }

  return {
    id: req.id,
    results: parsed.results,
    astFindings,
    stdout: parsed.stdout,
    error: parsed.error,
  };
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  handle(req)
    .then((resp) => (self as unknown as Worker).postMessage(resp))
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      (self as unknown as Worker).postMessage({
        id: req.id,
        results: [],
        astFindings: [],
        stdout: "",
        error: message,
      } satisfies WorkerResponse);
    });
};
