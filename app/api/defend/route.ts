import { defendRound } from "@/lib/ai/agents/defend";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
  transition,
} from "@/lib/db/attempts";
import type { GateState } from "@/lib/fsm";

export const runtime = "nodejs";

/** Gate 4.5 — Defend-your-solution. All rounds pass → POSTMORTEM. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      mode?: "ASK" | "SCORE";
      questionIndex?: number;
      question?: string;
      rubricPoint?: string;
      learnerAnswer?: string;
    };
    if (!body.attemptId) {
      return Response.json({ error: "attemptId required" }, { status: 400 });
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    if (attempt.state !== "REVIEW" && attempt.state !== "DEFEND") {
      return Response.json(
        { error: `Defend runs in DEFEND (current: ${attempt.state})` },
        { status: 409 },
      );
    }
    const problem = await loadProblemOr404(attempt.problemSlug);

    const mode = body.mode ?? "ASK";
    const result = await defendRound({
      mode,
      problemTitle: problem.title,
      code: attempt.draftCode ?? "",
      questionIndex: body.questionIndex ?? 0,
      rubricPoint: body.rubricPoint ?? body.question,
      learnerAnswer: body.learnerAnswer,
    });

    await pushTrace(
      attempt.id,
      `DEFEND ${mode} q=${body.questionIndex ?? 0} passed=${result.passed} score=${result.score}`,
    );

    // First ASK in REVIEW advances to DEFEND state.
    let state: GateState = attempt.state;
    if (state === "REVIEW" && mode === "ASK") {
      const t = await transition(attempt.id, "REVIEW_PASS");
      state = t.state;
    }

    // Final SCORE round passing → POSTMORTEM.
    const finalRound = (body.questionIndex ?? 0) >= 2;
    if (mode === "SCORE" && (result.allPassed || (result.passed && finalRound))) {
      const t = await transition(attempt.id, "DEFEND_PASS");
      state = t.state;
    }

    return Response.json({ result, state });
  } catch (err) {
    return jsonError(err);
  }
}
