import { gradeDeconstruct } from "@/lib/ai/agents/rubric";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
  transition,
} from "@/lib/db/attempts";

export const runtime = "nodejs";

/** Gate 1 — Deconstruct rubric. Pass unlocks Gate 2 (Think). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      response?: string;
    };
    if (!body.attemptId || !body.response?.trim()) {
      return Response.json(
        { error: "attemptId and response required" },
        { status: 400 },
      );
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    if (attempt.state !== "DECONSTRUCT") {
      return Response.json(
        { error: `Rubric only runs in DECONSTRUCT (current: ${attempt.state})` },
        { status: 409 },
      );
    }
    const problem = await loadProblemOr404(attempt.problemSlug);

    const result = await gradeDeconstruct({
      problemTitle: problem.title,
      problemSummary: problem.statementSummary,
      learnerResponse: body.response,
    });

    await pushTrace(
      attempt.id,
      `GATE1 ${result.passed ? "PASS" : "FAIL"} score=${result.score} :: ${body.response.slice(0, 500)}`,
    );

    if (result.passed) {
      const { state } = await transition(attempt.id, "RUBRIC_PASS");
      return Response.json({ result, state });
    }
    const { state } = await transition(attempt.id, "RUBRIC_FAIL");
    return Response.json({ result, state });
  } catch (err) {
    return jsonError(err);
  }
}
