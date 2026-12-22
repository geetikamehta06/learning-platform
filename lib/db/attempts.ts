import "server-only";
import { randomUUID } from "crypto";
import {
  appendEvent,
  getAttempt,
  getProblem,
  saveAttempt,
} from "./index";
import {
  applyEvent,
  initialContext,
  type AttemptMode,
  type GateEvent,
  type GateState,
} from "../fsm";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function createAttempt(input: {
  problemSlug: string;
  mode?: AttemptMode;
}): Promise<Awaited<ReturnType<typeof getAttempt>>> {
  const problem = await getProblem(input.problemSlug);
  if (!problem) throw new ApiError("Problem not found", 404);

  const mode = input.mode ?? "standard";
  const started = applyEvent("IDLE", "START", initialContext(mode));
  if (!started.ok) throw new ApiError(started.error ?? "Cannot start", 409);

  const attempt = {
    id: randomUUID(),
    userId: null,
    problemSlug: problem.slug,
    state: started.state,
    mode,
    ctx: started.ctx,
    draftCode: null,
    hintsUsed: 0,
    independenceScore: 100,
    gateTrace: [] as string[],
    startedAt: new Date().toISOString(),
    completedAt: null,
  };
  await saveAttempt(attempt);
  await appendEvent({
    attemptId: attempt.id,
    gate: "IDLE",
    payload: { event: "START" },
    at: new Date().toISOString(),
  });
  return attempt;
}

export async function loadAttemptOr404(id: string) {
  const attempt = await getAttempt(id);
  if (!attempt) throw new ApiError("Attempt not found", 404);
  return attempt;
}

export async function loadProblemOr404(slug: string) {
  const problem = await getProblem(slug);
  if (!problem) throw new ApiError("Problem not found", 404);
  return problem;
}

/**
 * Apply a FSM event server-side — the ONLY way state advances.
 * Persists attempt + gate event atomically enough for M1 (single-process).
 */
export async function transition(
  attemptId: string,
  event: GateEvent,
  payload?: unknown,
): Promise<{ state: GateState; attempt: Awaited<ReturnType<typeof getAttempt>> }> {
  const attempt = await loadAttemptOr404(attemptId);
  const result = applyEvent(attempt.state, event, attempt.ctx);
  if (!result.ok) throw new ApiError(result.error ?? "Invalid transition", 409);

  attempt.state = result.state;
  attempt.ctx = result.ctx;
  if (event === "HINT_REQUESTED") attempt.hintsUsed = result.ctx.hintLevel;
  if (result.state === "DONE") attempt.completedAt = new Date().toISOString();

  await saveAttempt(attempt);
  await appendEvent({
    attemptId,
    gate: attempt.problemSlug,
    payload: { event, ...(payload ? { payload } : {}) },
    at: new Date().toISOString(),
  });
  return { state: result.state, attempt };
}

export async function pushTrace(attemptId: string, entry: string): Promise<void> {
  const attempt = await loadAttemptOr404(attemptId);
  attempt.gateTrace.push(entry.slice(0, 2000));
  await saveAttempt(attempt);
}

export function jsonError(err: unknown): Response {
  if (err instanceof ApiError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  const message = err instanceof Error ? err.message : "Internal error";
  return Response.json({ error: message }, { status: 500 });
}
