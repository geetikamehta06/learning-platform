"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Editor from "@/components/Editor";
import RosettaDrawer from "@/components/RosettaDrawer";
import { pyodideRunner, type TestCaseResult } from "@/lib/exec/runPython";
import { LIMITS, type GateState } from "@/lib/fsm";
import type { Problem } from "@/lib/db/types";

interface Attempt {
  id: string;
  problemSlug?: string;
  state: GateState;
  ctx: { socraticRound: number; hintLevel: number; overrideUsed: boolean; mode: string };
  draftCode: string | null;
  hintsUsed: number;
  independenceScore: number;
  gateTrace: string[];
}

interface GradeResult {
  passed: boolean;
  score: number;
  nextQuestion?: string;
  missing?: string[];
  feedback?: string;
  notes?: string;
}

interface HintMsg {
  level: number;
  hint: string;
}

interface ReviewResult {
  timeComplexity: string;
  spaceComplexity: string;
  readabilityScore: number;
  idioms: { issue: string; suggestion: string; javaEquivalent: string }[];
  summary: string;
}

interface PostmortemResult {
  tags: string[];
  evidence: { tag: string; detail: string }[];
  takeaway: string;
  drillSeed: string;
}

const GATE_FLOW = [
  { key: "1", label: "Understand", states: ["DECONSTRUCT"] },
  { key: "2", label: "Plan", states: ["THINK"] },
  { key: "3", label: "Hints", states: ["THINK", "CODING"] },
  { key: "4", label: "Code", states: ["CODING", "REVIEW"] },
  { key: "5", label: "Explain", states: ["DEFEND"] },
  { key: "6", label: "Review", states: ["POSTMORTEM", "DONE"] },
] as const;

function initialStateTemplate(entry: string): string {
  return `def ${entry}(*args):\n    # TODO: your solution\n    pass\n`;
}

export default function Workspace({ problem, blindMode = false }: { problem: Problem; blindMode?: boolean }) {
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [phase, setPhase] = useState<GateState>("IDLE");
  const [error, setError] = useState<string | null>(null);

  const [deconstructText, setDeconstructText] = useState("");
  const [thinkText, setThinkText] = useState("");
  const [traceText, setTraceText] = useState("");
  const [grade, setGrade] = useState<GradeResult | null>(null);

  const [code, setCode] = useState(() => initialStateTemplate(problem.entryFunction));
  const [hints, setHints] = useState<HintMsg[]>([]);
  const [hintBusy, setHintBusy] = useState(false);
  const [stuckOffer, setStuckOffer] = useState(false);

  const [runResults, setRunResults] = useState<TestCaseResult[] | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [stdout, setStdout] = useState("");
  const [astFindings, setAstFindings] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [consecutiveFails, setConsecutiveFails] = useState(0);

  const [speedrunFills, setSpeedrunFills] = useState<Record<number, string>>({});
  const [speedrunResult, setSpeedrunResult] = useState<
    { passed: boolean; perLine: { index: number; expected: string; given: string; passed: boolean }[] } | null
  >(null);

  const [review, setReview] = useState<ReviewResult | null>(null);
  const [defendQuestion, setDefendQuestion] = useState<string | null>(null);
  const [defendAnswer, setDefendAnswer] = useState("");
  const [defendLog, setDefendLog] = useState<string[]>([]);
  const [defendIndex, setDefendIndex] = useState(0);
  const [postmortem, setPostmortem] = useState<PostmortemResult | null>(null);
  const [drill, setDrill] = useState<{
    title: string;
    prompt: string;
    stubCode: string;
    minutes: number;
  } | null>(null);

  const lastProgressRef = useRef(Date.now());
  const attemptIdRef = useRef<string | null>(null);

  /** Guided problems carry fixtures; sheet questions are self-assessed. */
  const hasTests = problem.publicTests.length > 0 || problem.submitTests.length > 0;

  const touchProgress = () => {
    lastProgressRef.current = Date.now();
    setStuckOffer(false);
    setConsecutiveFails(0);
  };

  // Resume the in-progress attempt for this problem, else start a new one.
  // Idempotent across React Strict Mode double-mounts: a stored attempt id
  // (localStorage) always wins over creating a fresh attempt, so only one
  // POST /api/attempts ever fires per problem per session.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const storageKey = `attempt:${problem.slug}`;

        // Idempotency: resume existing attempt if one exists.
        const storedId = localStorage.getItem(storageKey);
        if (storedId && !cancelled) {
          const res = await fetch(`/api/attempts/${storedId}`);
          if (res.ok && !cancelled) {
            const data = (await res.json()) as { attempt?: Attempt };
            const a = data.attempt;
            if (a && a.state !== "DONE" && (!a.problemSlug || a.problemSlug === problem.slug)) {
              setAttempt(a);
              setPhase(a.state);
              attemptIdRef.current = a.id;
              if (a.draftCode) setCode(a.draftCode);
              return;
            }
          }
          localStorage.removeItem(storageKey);
        }

        // No resumable attempt — create a fresh one (exactly one POST).
        const res = await fetch("/api/attempts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ problemSlug: problem.slug }),
        });
        if (cancelled) return;
        const data = (await res.json()) as { attempt?: Attempt; error?: string };
        if (!res.ok || !data.attempt) throw new Error(data.error ?? "Failed to start");
        setAttempt(data.attempt);
        setPhase(data.attempt.state);
        attemptIdRef.current = data.attempt.id;
        localStorage.setItem(storageKey, data.attempt.id);
        if (data.attempt.draftCode) setCode(data.attempt.draftCode);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [problem.slug]);

  // Stuck detection (row 2): 10-min stall on Gates 1–3 → offer hint.
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        (phase === "DECONSTRUCT" || phase === "THINK" || phase === "CODING") &&
        Date.now() - lastProgressRef.current > LIMITS.STUCK_STALL_MS
      ) {
        setStuckOffer(true);
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [phase]);

  // Draft auto-save (debounced 1s) once the editor is unlocked.
  useEffect(() => {
    const unlocked =
      phase === "CODING" ||
      phase === "REVIEW" ||
      phase === "DEFEND" ||
      phase === "POSTMORTEM" ||
      phase === "DONE";
    if (!attemptIdRef.current || !unlocked) return;
    const t = setTimeout(() => {
      void fetch(`/api/attempts/${attemptIdRef.current}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftCode: code }),
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [code, phase]);

  const applyResponse = useCallback(
    (data: { attempt?: Attempt; state?: GateState }) => {
      if (data.attempt) setAttempt(data.attempt);
      if (data.state) setPhase(data.state);
      else if (data.attempt) setPhase(data.attempt.state);
    },
    [],
  );

  const call = useCallback(
    async (url: string, body: unknown): Promise<Record<string, unknown>> => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok) throw new Error((data.error as string) ?? `Request failed (${res.status})`);
      return data;
    },
    [],
  );

  async function submitGate1() {
    if (!attempt) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await call("/api/gates/rubric", {
        attemptId: attempt.id,
        response: deconstructText,
      });
      setGrade(data.result as GradeResult);
      applyResponse(data as { state: GateState });
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitGate2() {
    if (!attempt) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await call("/api/gates/think", {
        attemptId: attempt.id,
        response: thinkText,
      });
      setGrade(data.result as GradeResult);
      applyResponse(data as { state: GateState });
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function submitTrace() {
    if (!attempt) return;
    setError(null);
    try {
      const data = await call("/api/gates/trace", {
        attemptId: attempt.id,
        trace: traceText,
        approachSummary: thinkText || deconstructText,
      });
      const result = data.result as GradeResult;
      setGrade({ ...result, nextQuestion: result.feedback });
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function requestHint() {
    if (!attempt) return;
    const next = attempt.ctx.hintLevel + 1;
    if (next > LIMITS.MAX_HINT_LEVEL) return;
    setHintBusy(true);
    setError(null);
    try {
      const data = await call(`/api/hints/${next}`, { attemptId: attempt.id });
      const hint = data.hint as HintMsg;
      setHints((h) => [...h, hint]);
      if (data.attempt) setAttempt(data.attempt as Attempt);
      if (data.state) setPhase(data.state as GateState);
      setStuckOffer(false);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setHintBusy(false);
    }
  }

  async function useEscapeHatch() {
    if (!attempt) return;
    setError(null);
    try {
      const res = await fetch(`/api/attempts/${attempt.id}/event`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "GATE_OVERRIDE_PENALTY" }),
      });
      const data = (await res.json()) as { error?: string; attempt?: Attempt; state?: GateState };
      if (!res.ok) throw new Error(data.error ?? "Override failed");
      applyResponse(data);
      setGrade(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function runTests(isSubmit: boolean) {
    if (!attempt) return;
    setRunning(true);
    setRunError(null);
    try {
      const tests = isSubmit ? problem.submitTests : problem.publicTests;
      const out = await pyodideRunner.run({
        code,
        entry: problem.entryFunction,
        tests,
        runAst: true,
      });
      setRunResults(out.results);
      setStdout(out.stdout);
      setAstFindings(out.astFindings);
      if (out.error && out.results.length === 0) setRunError(out.error);

      const allPassed = out.results.length > 0 && out.results.every((r) => r.passed);
      if (isSubmit && allPassed) {
        const res = await fetch(`/api/attempts/${attempt.id}/event`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event: "TESTS_PASS" }),
        });
        const data = (await res.json()) as { error?: string; attempt?: Attempt; state?: GateState };
        if (!res.ok) throw new Error(data.error ?? "Transition failed");
        applyResponse(data);
        setConsecutiveFails(0);
        touchProgress();
      } else if (!allPassed) {
        setConsecutiveFails((c) => {
          const next = c + 1;
          // Stuck detection: same test fails 3× → offer hint (Gate 4).
          if (next >= LIMITS.STUCK_TEST_FAILURES) setStuckOffer(true);
          return next;
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  async function submitSpeedrun() {
    if (!attempt || !problem.speedrunSkeleton) return;
    setError(null);
    try {
      const fills = problem.speedrunSkeleton.blanks.map(
        (_, i) => speedrunFills[i] ?? "",
      );
      const data = await call("/api/gates/speedrun", { attemptId: attempt.id, fills });
      setSpeedrunResult(data as typeof speedrunResult);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  /** Sheet questions have no fixtures — the learner self-attests completion. */
  async function markAsSolved() {
    if (!attempt) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/attempts/${attempt.id}/event`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "TESTS_PASS" }),
      });
      const data = (await res.json()) as { error?: string; attempt?: Attempt; state?: GateState };
      if (!res.ok) throw new Error(data.error ?? "Transition failed");
      applyResponse(data);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  /** REVIEW → DEFEND without an AI review (e.g. AI key unavailable). */
  async function skipToDefend() {
    if (!attempt) return;
    setError(null);
    try {
      const res = await fetch(`/api/attempts/${attempt.id}/event`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "REVIEW_PASS" }),
      });
      const data = (await res.json()) as { error?: string; attempt?: Attempt; state?: GateState };
      if (!res.ok) throw new Error(data.error ?? "Transition failed");
      applyResponse(data);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function fetchReview() {
    if (!attempt) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await call("/api/review", {
        attemptId: attempt.id,
        code,
        astFindings,
        sourceLanguage: "java",
      });
      setReview(data.result as ReviewResult);
      if (data.state) setPhase(data.state as GateState);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function askDefend() {
    if (!attempt) return;
    setError(null);
    try {
      const data = await call("/api/defend", {
        attemptId: attempt.id,
        mode: "ASK",
        questionIndex: defendIndex,
      });
      const result = data.result as { question: string };
      setDefendQuestion(result.question);
      if (data.state) setPhase(data.state as GateState);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  async function scoreDefend() {
    if (!attempt || !defendQuestion) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await call("/api/defend", {
        attemptId: attempt.id,
        mode: "SCORE",
        questionIndex: defendIndex,
        rubricPoint: defendQuestion,
        learnerAnswer: defendAnswer,
      });
      const result = data.result as { passed: boolean; score: number };
      setDefendLog((l) => [
        ...l,
        `Q${defendIndex + 1}: ${defendQuestion}\nA: ${defendAnswer}\n→ ${result.passed ? "passed" : "not yet"} (${result.score})`,
      ]);
      setDefendAnswer("");
      setDefendQuestion(null);
      if (data.state && data.state !== phase) {
        setPhase(data.state as GateState);
      } else if (result.passed) {
        setDefendIndex((i) => i + 1);
      }
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function runPostmortem() {
    if (!attempt) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await call("/api/postmortem", {
        attemptId: attempt.id,
        finalCode: code,
      });
      setPostmortem(data.result as PostmortemResult);
      if (data.state) setPhase(data.state as GateState);
      touchProgress();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function makeDrill() {
    if (!attempt || !postmortem || postmortem.tags.length === 0) return;
    setError(null);
    try {
      const data = await call("/api/drills/generate", {
        attemptId: attempt.id,
        tag: postmortem.tags[0],
        seed: postmortem.drillSeed,
      });
      setDrill(data.drill as typeof drill);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const independence = attempt
    ? Math.max(
        0,
        100 -
          attempt.hintsUsed * 10 -
          (attempt.ctx.overrideUsed ? 20 : 0),
      )
    : 100;

  const hintLocked = !attempt || attempt.ctx.hintLevel >= LIMITS.MAX_HINT_LEVEL;

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6">
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          {!blindMode ? (
            <>
              <h1 className="text-xl font-bold">{problem.title}</h1>
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                {problem.moduleSlug} · {problem.difficulty}
              </p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold">Hidden Problem</h1>
              <p className="text-xs uppercase tracking-wide text-zinc-500">
                Topic hidden until Gate 2 · {problem.difficulty}
              </p>
            </>
          )}
        </div>
        <div className="flex gap-4 text-xs text-zinc-600 dark:text-zinc-400">
          <span>
            Independence{" "}
            <b className={independence >= 70 ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
              {independence}
            </b>
          </span>
          <span>
            Hints <b className="text-sky-600 dark:text-sky-400">{attempt?.hintsUsed ?? 0}/4</b>
          </span>
          <span>
            Fail streak <b className="text-amber-600 dark:text-amber-400">{consecutiveFails}</b>
          </span>
          <span>
            Mode <b className="text-zinc-700 dark:text-zinc-300">{attempt?.ctx.mode ?? "—"}</b>
          </span>
        </div>
      </header>

  {/* Gate progress */}
  <nav className="mb-4 flex flex-wrap gap-2">
    {GATE_FLOW.map((g) => {
      const active = (g.states as readonly string[]).includes(phase);
      const canAdvance = g.key !== "5" && (phase as string) !== "DONE";
      const done =
        phase === "DONE" ||
        (!active &&
          GATE_FLOW.findIndex((x) =>
            (x.states as readonly string[]).includes(phase as string),
          ) >
            GATE_FLOW.findIndex((x) => x.key === g.key));
      return (
        <span
          key={g.key}
          className={`rounded-full border px-3 py-1 text-xs cursor-pointer ${
            active
              ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300"
              : done
                ? "border-zinc-300 dark:border-zinc-700 bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                : "border-zinc-200 dark:border-zinc-800 text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-900/60"}
          `}
          onClick={() => {
            if (canAdvance && !active && phase !== "DONE") {
              const currentIndex = GATE_FLOW.findIndex((x) => x.key === (phase as string));
              const targetIndex = GATE_FLOW.findIndex((x) => x.key === g.key);
              if (targetIndex > currentIndex) {
                // Advance to next gate display-only (no form submission)
                setPhase(g.key as GateState);
                touchProgress();
              }
            }
          }}
        >
          {g.key} {g.label}
        </span>
      );
    })}
  </nav>

      {/* Problem statement + examples */}
      <section className="mb-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/40 p-4">
        <h2 className="mb-1 font-semibold">Problem</h2>
        {!blindMode ? (
          <p className="mb-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
            {problem.statementSummary}
          </p>
        ) : (
          <p className="mb-3 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 italic">
            The topic and full statement are hidden until you pass Gate 2
            (Think). Deconstruct the problem from the examples below, then
            reason about your approach before the editor unlocks.
          </p>
        )}
        <div className="mb-3 text-sm">
          <span className="text-zinc-600 dark:text-zinc-400">Implement </span>
          <code className="rounded bg-zinc-100 dark:bg-zinc-950 px-1.5 py-0.5 font-mono text-xs ring-1 ring-zinc-200 dark:ring-zinc-800">
            {problem.entryFunction}
          </code>
          <span className="text-zinc-600 dark:text-zinc-400">
            {" "}— the code editor unlocks after Step 2.
          </span>
        </div>
        {problem.publicTests.length > 0 ? (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Examples
            </p>
            <ul className="space-y-1">
              {problem.publicTests.map((t, i) => (
                <li
                  key={i}
                  className="rounded bg-white dark:bg-zinc-950 px-2 py-1.5 font-mono text-xs ring-1 ring-zinc-200 dark:ring-zinc-800"
                >
                  <span className="text-zinc-500">Input:</span>{" "}
                  {`${problem.entryFunction}(${t.args
                    .map((a) => JSON.stringify(a))
                    .join(", ")})`}
                  <span className="mx-2 text-zinc-500">→</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {JSON.stringify(t.expected)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-zinc-500">
              Hidden test cases run on Submit.
            </p>
          </div>
        ) : (
          <p className="text-xs text-zinc-500">
            Self-assessed practice problem — no fixed test cases. Verify your
            solution on your own examples, then use “Mark as solved”.
          </p>
        )}
      </section>

      {error && (
        <div className="mb-4 rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {error}{" "}
          <button className="underline" onClick={() => setError(null)}>
            dismiss
          </button>
        </div>
      )}

      {!attempt && !error && (
        <p className="text-sm text-zinc-500">Starting attempt…</p>
      )}

      {/* Stuck hint offer (row 2) */}
      {stuckOffer && (phase === "DECONSTRUCT" || phase === "THINK" || phase === "CODING") && (
        <div className="mb-4 flex items-center justify-between rounded border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/40 px-3 py-2 text-sm text-sky-700 dark:text-sky-200">
          <span>
            You&apos;ve been stuck a while — want a hint? (L
            {(attempt?.ctx.hintLevel ?? 0) + 1} · lowers Independence Score)
          </span>
          <button
            onClick={requestHint}
            disabled={hintBusy || hintLocked}
            className="rounded bg-sky-600 text-white dark:bg-sky-800 px-3 py-1 text-xs disabled:opacity-50"
          >
            {hintBusy ? "Thinking…" : "Give me L" + ((attempt?.ctx.hintLevel ?? 0) + 1)}
          </button>
        </div>
      )}

      {/* Hints received */}
      {hints.length > 0 && (
        <div className="mb-4 space-y-2">
          {hints.map((h, i) => (
            <div key={i} className="rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900/60 px-3 py-2 text-sm">
              <span className="mr-2 text-xs text-sky-600 dark:text-sky-400">L{h.level}</span>
              <span className="whitespace-pre-wrap text-zinc-800 dark:text-zinc-200">{h.hint}</span>
            </div>
          ))}
        </div>
      )}

      {/* Step 1 — Understand */}
      {attempt?.state === "DECONSTRUCT" && (
        <section className="mb-6 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="mb-1 font-semibold">Step 1 · Understand the problem</h2>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            In your own words: (1) what goes in and what comes out, and (2) any
            tricky cases like an empty list or single item. The code editor
            unlocks after Step 2.
          </p>
          <textarea
            value={deconstructText}
            onChange={(e) => {
              setDeconstructText(e.target.value);
              touchProgress();
            }}
            rows={5}
            className="w-full rounded bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-800 dark:text-zinc-200 outline-none ring-1 ring-zinc-300 dark:ring-zinc-800 focus:ring-emerald-700"
            placeholder="Example: Input is a list like [1, 2, 3]. Output is a new reversed list [3, 2, 1] without changing the original. Tricky cases: [] or [7]."
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              onClick={submitGate1}
              disabled={submitting || !deconstructText.trim()}
              className="rounded bg-emerald-600 text-white dark:bg-emerald-800 px-4 py-1.5 text-sm disabled:opacity-50"
            >
              {submitting ? "Checking…" : "Check my understanding"}
            </button>
            <button
              onClick={requestHint}
              disabled={hintBusy || hintLocked || attempt?.ctx.hintLevel >= 4}
              className="rounded bg-sky-600 text-white dark:bg-sky-800 px-3 py-1.5 text-sm disabled:opacity-50"
            >
              Get Hint L{(attempt?.ctx.hintLevel ?? 0) + 1} (−10 pts)
            </button>
            {attempt.ctx.socraticRound >= LIMITS.MAX_SOCRATIC_ROUNDS && !attempt.ctx.overrideUsed && (
              <button
                onClick={useEscapeHatch}
                className="rounded border border-amber-300 dark:border-amber-800 px-3 py-1.5 text-sm text-amber-600 dark:text-amber-400"
              >
                Skip step (−20 pts)
              </button>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
            <textarea
              value={traceText}
              onChange={(e) => setTraceText(e.target.value)}
              rows={2}
              className="w-full rounded bg-zinc-50 dark:bg-zinc-950 p-2 text-sm text-zinc-700 dark:text-zinc-300 outline-none ring-1 ring-zinc-300 dark:ring-zinc-800"
              placeholder="Optional: walk through a small example step by step, e.g. [1, 2, 3] → [3, 2, 1]"
            />
            <button
              onClick={submitTrace}
              disabled={!traceText.trim()}
              className="shrink-0 rounded border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-sm text-zinc-700 dark:text-zinc-300 disabled:opacity-50"
              title="Optional step-by-step example check"
            >
              Check Example
            </button>
          </div>
          {grade && (
            <div className="mt-3 rounded bg-zinc-100 dark:bg-zinc-900 p-3 text-sm">
              <b className={grade.passed ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                {grade.passed ? "Passed" : `Not yet (${grade.score})`} · round{" "}
                {attempt.ctx.socraticRound + (grade.passed ? 0 : 1)}/2
              </b>
              {grade.missing && grade.missing.length > 0 && (
                <ul className="mt-1 list-inside list-disc text-zinc-600 dark:text-zinc-400">
                  {grade.missing.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
              {grade.nextQuestion && (
                <p className="mt-2 text-zinc-800 dark:text-zinc-200">→ {grade.nextQuestion}</p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Step 2 — Plan */}
      {attempt?.state === "THINK" && (
        <section className="mb-6 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="mb-1 font-semibold">Step 2 · Plan before coding</h2>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            Describe your simple idea first, then how you can make it faster or
            cleaner. The code editor unlocks right after this passes.
          </p>
          <textarea
            value={thinkText}
            onChange={(e) => {
              setThinkText(e.target.value);
              touchProgress();
            }}
            rows={6}
            className="w-full rounded bg-zinc-50 dark:bg-zinc-950 p-3 text-sm text-zinc-800 dark:text-zinc-200 outline-none ring-1 ring-zinc-300 dark:ring-zinc-800 focus:ring-emerald-700"
            placeholder="Simple idea: … / Faster or cleaner idea: …"
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={submitGate2}
              disabled={submitting || !thinkText.trim()}
              className="rounded bg-emerald-600 text-white dark:bg-emerald-800 px-4 py-1.5 text-sm disabled:opacity-50"
            >
              {submitting ? "Grading…" : "Submit reasoning"}
            </button>
            <button
              onClick={requestHint}
              disabled={hintBusy || hintLocked || attempt?.ctx.hintLevel >= 4}
              className="rounded bg-sky-600 text-white dark:bg-sky-800 px-3 py-1.5 text-sm disabled:opacity-50"
            >
              L{(attempt?.ctx.hintLevel ?? 0) + 1} · −10 independence
            </button>
            <button
              onClick={submitTrace}
              disabled={!traceText.trim()}
              className="rounded border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-sm text-zinc-700 dark:text-zinc-300 disabled:opacity-50"
              >
              Check hand-trace
            </button>
            {attempt.ctx.socraticRound >= LIMITS.MAX_SOCRATIC_ROUNDS && !attempt.ctx.overrideUsed && (
              <button
                onClick={useEscapeHatch}
                className="rounded border border-amber-300 dark:border-amber-800 px-3 py-1.5 text-sm text-amber-600 dark:text-amber-400"
              >
                Unlock with penalty (−20 independence)
              </button>
            )}
          </div>
          <textarea
            value={traceText}
            onChange={(e) => setTraceText(e.target.value)}
            rows={2}
            className="mt-2 w-full rounded bg-zinc-50 dark:bg-zinc-950 p-2 text-sm text-zinc-700 dark:text-zinc-300 outline-none ring-1 ring-zinc-300 dark:ring-zinc-800"
            placeholder="Optional: hand-trace your approach on a small input…"
          />
          {grade && (
            <div className="mt-3 rounded bg-zinc-100 dark:bg-zinc-900 p-3 text-sm">
              <b className={grade.passed ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}>
                {grade.passed ? "Passed" : `Not yet (${grade.score})`}
              </b>
              {grade.notes && <p className="mt-1 text-zinc-600 dark:text-zinc-400">{grade.notes}</p>}
              {grade.nextQuestion && (
                <p className="mt-2 text-zinc-800 dark:text-zinc-200">→ {grade.nextQuestion}</p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Gate 4 — Coding */}
      {(attempt?.state === "CODING" ||
        attempt?.state === "REVIEW" ||
        attempt?.state === "DEFEND" ||
        attempt?.state === "POSTMORTEM" ||
        attempt?.state === "DONE") && (
        <section className="mb-4 overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 px-4 py-2">
            <h2 className="text-sm font-semibold">
              Gate 4 · {attempt.state === "CODING" ? "Code" : "Review"}
            </h2>
            <div className="flex gap-2">
              {hasTests ? (
                <>
                  <button
                    onClick={() => runTests(false)}
                    disabled={running}
                    className="rounded bg-zinc-200 dark:bg-zinc-800 px-3 py-1 text-xs text-zinc-800 dark:text-zinc-200 disabled:opacity-50"
                  >
                    {running ? "Running…" : "Run tests"}
                  </button>
                  {attempt.state === "CODING" && (
                    <button
                      onClick={() => runTests(true)}
                      disabled={running || submitting}
                      className="rounded bg-emerald-600 text-white dark:bg-emerald-800 px-3 py-1 text-xs disabled:opacity-50"
                    >
                      Submit
                    </button>
                  )}
                </>
              ) : (
                attempt.state === "CODING" && (
                  <button
                    onClick={markAsSolved}
                    disabled={submitting}
                    className="rounded bg-emerald-600 text-white dark:bg-emerald-800 px-3 py-1 text-xs disabled:opacity-50"
                    title="Self-assessed practice problem — no automated tests"
                  >
                    {submitting ? "Saving…" : "Mark as solved"}
                  </button>
                )
              )}
              {attempt.state === "REVIEW" && !review && (
                <button
                  onClick={fetchReview}
                  disabled={submitting}
                  className="rounded bg-sky-600 px-3 py-1 text-xs text-white dark:bg-sky-900 dark:text-sky-200 disabled:opacity-50"
                >
                  {submitting ? "Reviewing…" : "Get code review"}
                </button>
              )}
            </div>
          </div>
          <div className="grid md:grid-cols-2">
            <div className="border-r border-zinc-200 dark:border-zinc-800">
              <Editor value={code} onChange={setCode} readOnly={false} />
            </div>
            <div className="max-h-[340px] overflow-auto p-3 text-sm">
              {!hasTests && (
                <p className="mb-2 text-xs text-zinc-600 dark:text-zinc-400">
                  Self-assessed practice problem — no automated tests. When your
                  solution works, use “Mark as solved” to continue.
                </p>
              )}
              {runError && <p className="mb-2 text-red-600 dark:text-red-400">{runError}</p>}
              {stdout && (
                <pre className="mb-2 whitespace-pre-wrap text-zinc-500">{stdout}</pre>
              )}
              {runResults &&
                runResults.map((r, i) => (
                  <div
                    key={i}
                    className={`mb-1 rounded px-2 py-1 ${
                      r.passed ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300" : "bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300"
                    }`}
                  >
                    {r.passed ? "✓" : "✗"} [{JSON.stringify(r.args)}]
                    {r.error && <span className="block text-xs">{r.error}</span>}
                    {!r.passed && r.actual !== undefined && (
                      <span className="block text-xs">
                        got {JSON.stringify(r.actual)}
                      </span>
                    )}
                  </div>
                ))}
              {astFindings.length > 0 && (
                <div className="mt-3 rounded border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-2">
                  <p className="mb-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    Python idiom checks (in-worker AST)
                  </p>
                  {astFindings.map((f) => (
                    <p key={f} className="text-xs text-amber-700 dark:text-amber-200">
                      • {f}
                    </p>
                  ))}
                </div>
              )}
              {review && (
                <div className="mt-3 rounded border border-zinc-300 dark:border-zinc-700 p-2">
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Review · readability {review.readabilityScore}/100
                  </p>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                    Time {review.timeComplexity} · Space {review.spaceComplexity}
                  </p>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{review.summary}</p>
                </div>
              )}
            </div>
          </div>
          <RosettaDrawer reviewIdioms={review?.idioms} />
        </section>
      )}

      {/* Critical-Line Speedrun (row 5) */}
      {problem.speedrunSkeleton &&
        (attempt?.state === "THINK" || attempt?.state === "CODING") && (
          <section className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
            <h2 className="mb-1 text-sm font-semibold">
              Critical-Line Speedrun <span className="text-zinc-500">(Gate 3 alt · zero LLM)</span>
            </h2>
            <p className="mb-2 text-xs text-zinc-500">
              Fill the critical lines — hover-free Java equivalents live in the
              Rosetta drawer.
            </p>
            <div className="space-y-1 font-mono text-xs">
              {problem.speedrunSkeleton.blanks.map((line, i) => {
                const critical = problem.speedrunSkeleton!.critical.includes(i);
                return (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-4 text-right text-zinc-600">{i + 1}</span>
                    {critical ? (
                      <input
                        value={speedrunFills[i] ?? ""}
                        onChange={(e) =>
                          setSpeedrunFills((f) => ({ ...f, [i]: e.target.value }))
                        }
                        className="flex-1 rounded bg-zinc-50 dark:bg-zinc-950 px-2 py-1 text-zinc-800 dark:text-zinc-200 outline-none ring-1 ring-zinc-300 dark:ring-zinc-800 focus:ring-sky-700"
                        placeholder={line.replace(/^[^:]+:\s*/, "")}
                      />
                    ) : (
                      <code className="flex-1 text-zinc-500">{line}</code>
                    )}
                    {speedrunResult && (
                      <span className={speedrunResult.perLine.find((p) => p.index === i)?.passed ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                        {speedrunResult.perLine.find((p) => p.index === i)?.passed ? "✓" : "✗"}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              onClick={submitSpeedrun}
              className="mt-2 rounded bg-zinc-200 dark:bg-zinc-800 px-3 py-1 text-xs"
            >
              Check fills
            </button>
          </section>
        )}

      {/* Gate 4.5 — Defend (visible from REVIEW so the flow can never deadlock) */}
      {(attempt?.state === "DEFEND" || attempt?.state === "REVIEW") && (
        <section className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="mb-1 font-semibold">Gate 4.5 · Defend your solution</h2>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            2–3 follow-ups on complexity, edge cases, and trade-offs. Pass all to
            reach the post-mortem.
          </p>
          {attempt.state === "REVIEW" && (
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Continue to defend — or grab the AI review first from the Code
                panel above.
              </p>
              <button
                onClick={skipToDefend}
                disabled={submitting}
                className="rounded border border-zinc-300 dark:border-zinc-700 px-3 py-1 text-xs text-zinc-700 dark:text-zinc-300 disabled:opacity-50"
              >
                Continue without review
              </button>
            </div>
          )}
          {defendLog.length > 0 && (
            <pre className="mb-3 whitespace-pre-wrap rounded bg-zinc-100 dark:bg-zinc-900 p-2 text-xs text-zinc-600 dark:text-zinc-400">
              {defendLog.join("\n\n")}
            </pre>
          )}
          {defendQuestion ? (
            <div>
              <p className="mb-2 text-sm text-sky-700 dark:text-sky-300">→ {defendQuestion}</p>
              <textarea
                value={defendAnswer}
                onChange={(e) => setDefendAnswer(e.target.value)}
                rows={3}
                className="w-full rounded bg-zinc-50 dark:bg-zinc-950 p-3 text-sm outline-none ring-1 ring-zinc-300 dark:ring-zinc-800"
                placeholder="Your answer…"
              />
              <button
                onClick={scoreDefend}
                disabled={submitting || !defendAnswer.trim()}
                className="mt-2 rounded bg-emerald-600 text-white dark:bg-emerald-800 px-4 py-1.5 text-sm disabled:opacity-50"
              >
                {submitting ? "Scoring…" : "Answer"}
              </button>
            </div>
          ) : (
            <button
              onClick={askDefend}
              className="rounded bg-sky-600 px-4 py-1.5 text-sm text-white dark:bg-sky-900 dark:text-sky-100"
            >
              {defendIndex === 0 ? "Start defending" : `Next question (${defendIndex + 1}/3)`}
            </button>
          )}
        </section>
      )}

      {/* Gate 5 — Post-mortem */}
      {attempt?.state === "POSTMORTEM" && (
        <section className="mb-4 rounded-lg border border-zinc-200 dark:border-zinc-800 p-4">
          <h2 className="mb-2 font-semibold">Gate 5 · Post-mortem</h2>
          {!postmortem ? (
            <button
              onClick={runPostmortem}
              disabled={submitting}
              className="rounded bg-emerald-600 text-white dark:bg-emerald-800 px-4 py-1.5 text-sm disabled:opacity-50"
            >
              {submitting ? "Diagnosing…" : "Run diagnostician"}
            </button>
          ) : (
            <div>
              <div className="mb-2 flex flex-wrap gap-2">
                {postmortem.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-red-100 dark:bg-red-950/60 px-2 py-0.5 text-xs text-red-700 dark:text-red-300"
                  >
                    {t}
                  </span>
                ))}
                {postmortem.tags.length === 0 && (
                  <span className="text-xs text-emerald-600 dark:text-emerald-400">Clean run — no failure tags</span>
                )}
              </div>
              <p className="text-sm text-zinc-700 dark:text-zinc-300">{postmortem.takeaway}</p>
              <ul className="mt-2 space-y-1">
                {postmortem.evidence.map((e) => (
                  <li key={e.tag} className="text-xs text-zinc-500">
                    <b>{e.tag}:</b> {e.detail}
                  </li>
                ))}
              </ul>
              {!drill && postmortem.tags.length > 0 && (
                <button
                  onClick={makeDrill}
                  className="mt-3 rounded bg-zinc-200 dark:bg-zinc-800 px-3 py-1.5 text-sm"
                >
                  Generate 5-min micro-drill
                </button>
              )}
              {drill && (
                <div className="mt-3 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-900 p-3">
                  <p className="text-sm font-medium">
                    {drill.title}{" "}
                    <span className="text-xs text-zinc-500">~{drill.minutes} min</span>
                  </p>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{drill.prompt}</p>
                  <pre className="mt-2 rounded bg-zinc-50 dark:bg-zinc-950 p-2 text-xs text-zinc-700 dark:text-zinc-300">
                    {drill.stubCode}
                  </pre>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {attempt?.state === "DONE" && (
        <section className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 p-6 text-center">
          <h2 className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">Attempt complete</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Independence {independence} · Hints {attempt.hintsUsed}/4
            {attempt.ctx.overrideUsed && " · escape hatch used"}
          </p>
        </section>
      )}
    </main>
  );
}
