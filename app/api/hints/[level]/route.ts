import { buildHint } from "@/lib/ai/agents/hint";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
  transition,
} from "@/lib/db/attempts";
import { LIMITS, type HintLevel } from "@/lib/fsm";

export const runtime = "nodejs";

type Params = { params: Promise<{ level: string }> };

/**
 * Progressive Hint Ladder — level-isolated context enforced in
 * lib/ai/agents/hint.ts. L3/L4 reference material never leaves the server
 * for lower levels (spoiler guard asserts before response).
 */
export async function POST(request: Request, { params }: Params) {
  try {
    const { level: levelRaw } = await params;
    const level = Number(levelRaw) as HintLevel;
    if (!Number.isInteger(level) || level < 1 || level > LIMITS.MAX_HINT_LEVEL) {
      return Response.json(
        { error: `Level must be 1–${LIMITS.MAX_HINT_LEVEL}` },
        { status: 400 },
      );
    }

    const body = (await request.json()) as { attemptId?: string };
    if (!body.attemptId) {
      return Response.json({ error: "attemptId required" }, { status: 400 });
    }
    const attempt = await loadAttemptOr404(body.attemptId);

    // FSM enforces budget, state, and mock-mode lock.
    const { state } = await transition(attempt.id, "HINT_REQUESTED", { level });
    const fresh = await loadAttemptOr404(attempt.id);
    if (fresh.ctx.hintLevel !== level) {
      return Response.json(
        { error: `Hint ladder at L${fresh.ctx.hintLevel} — request L${fresh.ctx.hintLevel + 1}` },
        { status: 409 },
      );
    }

    const problem = await loadProblemOr404(attempt.problemSlug);
    const result = await buildHint({
      level,
      problemTitle: problem.title,
      problemSummary: problem.statementSummary,
      learnerReasoning: fresh.gateTrace.join("\n").slice(-3000) || "(none yet)",
      draftCode: fresh.draftCode ?? undefined,
      reference: problem.reference
        ? {
            pattern: problem.reference.pattern,
            stateTransition: problem.reference.stateTransition,
            snippet: problem.reference.snippet,
          }
        : undefined,
    });

    await pushTrace(attempt.id, `HINT L${level} issued`);
    return Response.json({ hint: result, state });
  } catch (err) {
    return jsonError(err);
  }
}
