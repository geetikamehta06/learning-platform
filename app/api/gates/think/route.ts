import { gradeThink } from "@/lib/ai/agents/think";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
  transition,
} from "@/lib/db/attempts";

export const runtime = "nodejs";

/** Gate 2 — Think Before Coding. Pass unlocks the code editor (CODING). */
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
    if (attempt.state !== "THINK") {
      return Response.json(
        { error: `Think grader only runs in THINK (current: ${attempt.state})` },
        { status: 409 },
      );
    }
    const problem = await loadProblemOr404(attempt.problemSlug);

    const result = await gradeThink({
      problemTitle: problem.title,
      problemSummary: problem.statementSummary,
      learnerResponse: body.response,
    });

    await pushTrace(
      attempt.id,
      `GATE2 ${result.passed ? "PASS" : "FAIL"} score=${result.score} :: ${body.response.slice(0, 500)}`,
    );

    if (result.passed) {
      const { state } = await transition(attempt.id, "THINK_PASS");
      return Response.json({ result, state });
    }
    const { state } = await transition(attempt.id, "THINK_FAIL");
    return Response.json({ result, state });
  } catch (err) {
    return jsonError(err);
  }
}
