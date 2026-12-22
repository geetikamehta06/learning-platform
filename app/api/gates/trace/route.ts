import { gradeTrace } from "@/lib/ai/agents/trace";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
} from "@/lib/db/attempts";

export const runtime = "nodejs";

/** Row 6 — Pre-Code Hand-Trace / Pattern Cue (Gate 1–2 supplement). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      trace?: string;
      approachSummary?: string;
    };
    if (!body.attemptId || !body.trace?.trim()) {
      return Response.json(
        { error: "attemptId and trace required" },
        { status: 400 },
      );
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    if (attempt.state !== "DECONSTRUCT" && attempt.state !== "THINK") {
      return Response.json(
        { error: `Trace only runs pre-code (current: ${attempt.state})` },
        { status: 409 },
      );
    }
    const problem = await loadProblemOr404(attempt.problemSlug);

    const result = await gradeTrace({
      problemTitle: problem.title,
      problemSummary: problem.statementSummary,
      approachSummary: body.approachSummary ?? "",
      learnerTrace: body.trace,
    });

    await pushTrace(
      attempt.id,
      `TRACE score=${result.score} :: ${body.trace.slice(0, 400)}`,
    );
    return Response.json({ result, state: attempt.state });
  } catch (err) {
    return jsonError(err);
  }
}
