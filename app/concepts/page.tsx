"use client";

import { useEffect, useState } from "react";
import Editor from "@/components/Editor";
import { pyodideRunner, type TestCaseResult } from "@/lib/exec/runPython";

type ConceptDrill = {
  slug: string;
  title: string;
  conceptTag: string;
  prerequisiteSlugs: string[];
  starterCode: string;
  tests: { args: unknown[]; expected: unknown }[];
  javaEquivalent: string | null;
};

type ConceptProgress = {
  userId: string | null;
  conceptSlug: string;
  mode: "learning" | "practice";
  passed: boolean;
  completedAt: string;
};

type ConceptGuide = {
  explanation: string;
  takeaway: string;
  workingExample: string;
};

const CONCEPT_GUIDES: Record<string, ConceptGuide> = {
  "heapq-basics": {
    explanation:
      "A min-heap lets you always grab the smallest item quickly without sorting the whole list every time. Use Python's built-in heapq module whenever you need priority ordering or top-K smallest elements.",
    takeaway: "heapq.heapify(nums) turns a list into a heap in-place; heappop() removes and returns the smallest item.",
    workingExample: `import heapq

def solve(nums):
    # Copy first so we don't mutate the caller's list
    heap = list(nums)
    # Transform the list into a min-heap in O(n) time
    heapq.heapify(heap)
    # Pop the smallest k = len(nums) // 2 elements
    k = len(nums) // 2
    return [heapq.heappop(heap) for _ in range(k)]`,
  },
  "deque-basics": {
    explanation:
      "Removing from the front of a regular Python list with pop(0) is slow because every other item has to shift left. collections.deque is built for fast O(1) appends and pops from both ends.",
    takeaway: "Use deque() with append() and popleft() for queues and BFS.",
    workingExample: `from collections import deque

def solve(ops):
    q = deque()
    out = []
    for op in ops:
        if op[0] == "append":
            q.append(op[1])
        elif op[0] == "popleft":
            # Return None when the queue is empty
            out.append(q.popleft() if q else None)
    return out`,
  },
  "counter-basics": {
    explanation:
      "Counting how many times each item appears is one of the most common tasks in Python. collections.Counter builds a frequency dictionary in a single line and gives you helpful methods like most_common().",
    takeaway: "Counter(nums).most_common(1)[0][0] returns the most frequent item cleanly.",
    workingExample: `from collections import Counter

def solve(nums):
    # Count every item's frequency in one pass
    counts = Counter(nums)
    # most_common(1) returns [(item, count)]
    return counts.most_common(1)[0][0]`,
  },
  "slicing-basics": {
    explanation:
      "Python slicing lets you copy, extract, or reverse sequences using [start:stop:step] syntax without writing manual index loops. A step of -1 walks backwards from the end.",
    takeaway: "s[::-1] returns a reversed copy of any string or list.",
    workingExample: `def solve(s):
    # [start:stop:step] with step -1 walks backwards
    return s[::-1]`,
  },
  "mutable-defaults": {
    explanation:
      "In Python, default argument values are created once when a function is defined—not each time it is called. Using [] as a default parameter shares the same list across calls, causing subtle bugs.",
    takeaway: "Always default optional collections to None and create a fresh list inside the function.",
    workingExample: `def solve(item, container=None):
    # Create a fresh list only when no container was passed
    if container is None:
        container = []
    container.append(item)
    return container`,
  },
};

const SEED_DRILLS: ConceptDrill[] = [
  {
    slug: "heapq-basics",
    title: "heapq — Min-Heap Operations",
    conceptTag: "heapq",
    prerequisiteSlugs: [],
    starterCode: `import heapq

def solve(nums):
    # TODO: use heapq to return the smallest k elements
    # where k = len(nums) // 2
    pass`,
    tests: [
      { args: [[3, 1, 4, 1, 5, 9]], expected: [1, 1, 3] },
      { args: [[10, 20, 5, 15]], expected: [5, 10] },
      { args: [[1]], expected: [] },
      { args: [[]], expected: [] },
    ],
    javaEquivalent: "PriorityQueue<Integer>",
  },
  {
    slug: "deque-basics",
    title: "collections.deque — O(1) Append/Pop",
    conceptTag: "deque",
    prerequisiteSlugs: [],
    starterCode: `from collections import deque

def solve(ops):
    # TODO: implement a queue using deque
    # ops: list of ["append", x] or ["popleft"]
    # return list of popleft results (None if empty)
    pass`,
    tests: [
      { args: [[["append", 1], ["append", 2], ["popleft"], ["popleft"]]], expected: [1, 2] },
      { args: [[["append", 5], ["popleft"], ["popleft"]]], expected: [5, null] },
    ],
    javaEquivalent: "ArrayDeque / LinkedList",
  },
  {
    slug: "counter-basics",
    title: "collections.Counter — Frequency Counting",
    conceptTag: "Counter",
    prerequisiteSlugs: [],
    starterCode: `from collections import Counter

def solve(nums):
    # TODO: return the element that appears most frequently
    pass`,
    tests: [
      { args: [[1, 2, 2, 3, 3, 3]], expected: 3 },
      { args: [[1, 1, 2, 2]], expected: 1 },
      { args: [[5]], expected: 5 },
    ],
    javaEquivalent: "HashMap<K, Integer> for counting",
  },
  {
    slug: "slicing-basics",
    title: "Python Slicing — Idiomatic Substrings",
    conceptTag: "slicing",
    prerequisiteSlugs: [],
    starterCode: `def solve(s):
    # TODO: return the reversed string using slicing
    pass`,
    tests: [
      { args: ["hello"], expected: "olleh" },
      { args: ["racecar"], expected: "racecar" },
      { args: [""], expected: "" },
    ],
    javaEquivalent: "StringBuilder + reverse()",
  },
  {
    slug: "mutable-defaults",
    title: "Mutable Default Arguments — Gotcha",
    conceptTag: "mutable-defaults",
    prerequisiteSlugs: [],
    starterCode: `def solve(item, container=None):
    # TODO: avoid the mutable default argument trap
    # append item to container and return it
    pass`,
    tests: [
      { args: [1], expected: [1] },
      { args: [2], expected: [2] },
      { args: [3, []], expected: [3] },
    ],
    javaEquivalent: "N/A — Java doesn't have default mutables",
  },
];

export default function ConceptsPage() {
  const [drills, setDrills] = useState<ConceptDrill[]>(SEED_DRILLS);
  const [progress, setProgress] = useState<Record<string, boolean>>({});
  const [mode, setMode] = useState<"learning" | "practice">("learning");
  const [showJava, setShowJava] = useState(false);
  const [expandedSlug, setExpandedSlug] = useState<string>("heapq-basics");
  const [codeBySlug, setCodeBySlug] = useState<Record<string, string>>({});
  const [runResults, setRunResults] = useState<Record<string, TestCaseResult[]>>({});
  const [runErrors, setRunErrors] = useState<Record<string, string | null>>({});
  const [runningSlug, setRunningSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const res = await fetch("/api/concepts");
      if (!res.ok) throw new Error("Failed to load concept drills");
      const data = (await res.json()) as { drills: ConceptDrill[]; progress: ConceptProgress[] };

      if (data.drills.length > 0) setDrills(data.drills);
      const progressMap: Record<string, boolean> = {};
      for (const p of data.progress ?? []) {
        progressMap[p.conceptSlug] = p.passed;
      }
      setProgress(progressMap);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Using default concept drills");
    } finally {
      setLoading(false);
    }
  }

  function getEditorCode(drill: ConceptDrill): string {
    const key = `${drill.slug}:${mode}`;
    if (codeBySlug[key] !== undefined) return codeBySlug[key];
    if (mode === "learning") {
      return CONCEPT_GUIDES[drill.slug]?.workingExample ?? drill.starterCode;
    }
    return drill.starterCode;
  }

  function setEditorCode(slug: string, value: string) {
    setCodeBySlug((prev) => ({ ...prev, [`${slug}:${mode}`]: value }));
  }

  async function markCompleted(slug: string) {
    try {
      const res = await fetch("/api/concepts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conceptSlug: slug, mode, passed: true }),
      });
      if (!res.ok) throw new Error("Failed to save progress");
      setProgress((prev) => ({ ...prev, [slug]: true }));
      setMessage(`Nice work! "${slug}" marked as completed.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save progress");
    }
  }

  async function runDrill(drill: ConceptDrill) {
    setRunningSlug(drill.slug);
    setRunErrors((prev) => ({ ...prev, [drill.slug]: null }));
    try {
      const res = await pyodideRunner.run({
        code: getEditorCode(drill),
        entry: "solve",
        tests: drill.tests,
        runAst: false,
      });
      if (res.timedOut) {
        setRunErrors((prev) => ({ ...prev, [drill.slug]: "Timed out after 5000ms." }));
      } else if (res.error) {
        setRunErrors((prev) => ({ ...prev, [drill.slug]: res.error ?? "Execution failed" }));
      } else {
        setRunResults((prev) => ({ ...prev, [drill.slug]: res.results }));
        const allPassed = res.results.length > 0 && res.results.every((r) => r.passed);
        if (allPassed && !progress[drill.slug]) {
          await markCompleted(drill.slug);
        }
      }
    } catch (err) {
      setRunErrors((prev) => ({
        ...prev,
        [drill.slug]: err instanceof Error ? err.message : "Failed to run Python",
      }));
    } finally {
      setRunningSlug(null);
    }
  }

  const completedCount = drills.filter((d) => progress[d.slug]).length;

  const modeDesc: Record<"learning" | "practice", string> = {
    learning: "Read the explanation, then run and tweak the working example to solidify the concept.",
    practice: "Write the solution from scratch using the concept you just learned and pass all tests.",
  };

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Python Concepts</h1>
          <p className="mt-2 max-w-2xl text-base text-zinc-600 dark:text-zinc-400">
            5-minute micro-lessons covering core Python data structures and
            common patterns. Learn by doing, no prior experience needed.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-2">
            <button
              onClick={() => setMode("learning")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                mode === "learning"
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              Learning Mode
            </button>
            <button
              onClick={() => setMode("practice")}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                mode === "practice"
                  ? "border-sky-500 bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300"
                  : "border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-300"
              }`}
            >
              Practice Mode
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
            <input
              type="checkbox"
              checked={showJava}
              onChange={(e) => setShowJava(e.target.checked)}
              className="rounded border-zinc-300 dark:border-zinc-700"
            />
            Show Java equivalents
          </label>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 px-4 py-2.5 text-sm">
        <span className="text-zinc-600 dark:text-zinc-300">{modeDesc[mode]}</span>
        <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
          {completedCount} of {drills.length} completed
        </span>
      </div>

      {loading && <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>}

      {!loading && (
        <div className="space-y-4">
          {drills.map((drill) => {
            const completed = Boolean(progress[drill.slug]);
            const isExpanded = expandedSlug === drill.slug;
            const guide = CONCEPT_GUIDES[drill.slug];
            const results = runResults[drill.slug];
            const runErr = runErrors[drill.slug];

            return (
              <div
                key={drill.slug}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-zinc-950"
              >
                <button
                  type="button"
                  onClick={() => setExpandedSlug(isExpanded ? "" : drill.slug)}
                  className="w-full text-left bg-zinc-50 dark:bg-zinc-900/40 px-4 py-3 hover:bg-zinc-100/70 dark:hover:bg-zinc-900/70 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {drill.title}
                      </h3>
                      <span className="rounded-full bg-zinc-200/70 dark:bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                        {drill.conceptTag}
                      </span>
                      {showJava && drill.javaEquivalent && (
                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                          · Java note:{" "}
                          <code className="rounded bg-zinc-100 dark:bg-zinc-950 px-1.5 py-0.5 font-mono text-xs">
                            {drill.javaEquivalent}
                          </code>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          completed
                            ? "bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
                            : "bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-900"
                        }`}
                      >
                        {completed ? "Completed" : "Ready to learn"}
                      </span>
                      <span className="text-xs text-zinc-400">{isExpanded ? "▾" : "▸"}</span>
                    </div>
                  </div>
                </button>

                {isExpanded && (
                  <div className="space-y-4 px-4 py-4">
                    {guide && (
                      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/30 p-3.5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                          What you&apos;ll learn
                        </p>
                        <p className="text-sm text-zinc-700 dark:text-zinc-300">
                          {guide.explanation}
                        </p>
                        <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                          Key idea: {guide.takeaway}
                        </p>
                      </div>
                    )}

                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                          {mode === "learning" ? "Working Example (Try editing & running)" : "Your Code"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCodeBySlug((prev) => {
                              const next = { ...prev };
                              delete next[`${drill.slug}:${mode}`];
                              return next;
                            })
                          }
                          className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                        >
                          Reset code
                        </button>
                      </div>
                      <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
                        <Editor
                          value={getEditorCode(drill)}
                          onChange={(val) => setEditorCode(drill.slug, val)}
                          height="200px"
                        />
                      </div>
                    </div>

                    {runErr && (
                      <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                        {runErr}
                      </div>
                    )}

                    {results && (
                      <div className="space-y-1.5">
                        {results.map((r, idx) => (
                          <div
                            key={idx}
                            className={`flex items-center justify-between rounded border px-3 py-1.5 font-mono text-xs ${
                              r.passed
                                ? "border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
                                : "border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 text-red-800 dark:text-red-300"
                            }`}
                          >
                            <span>
                              {r.passed ? "✓" : "✗"} Test {idx + 1}
                            </span>
                            <span>
                              expected {JSON.stringify(drill.tests[idx]?.expected)} · got{" "}
                              {r.error ? r.error : JSON.stringify(r.actual)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => runDrill(drill)}
                          disabled={runningSlug === drill.slug}
                          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50 transition"
                        >
                          {runningSlug === drill.slug ? "Running Python…" : "Run in Python"}
                        </button>
                        {mode === "learning" && !completed && (
                          <button
                            type="button"
                            onClick={() => markCompleted(drill.slug)}
                            className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition"
                          >
                            Mark completed
                          </button>
                        )}
                      </div>
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        ~5 min · {drill.tests.length} checks
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!loading && (
        <p className="mt-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
          You&apos;ve completed {completedCount} of {drills.length} concepts.
        </p>
      )}

      {message && (
        <div className="mt-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-300">
          {message}
        </div>
      )}
    </main>
  );
}
