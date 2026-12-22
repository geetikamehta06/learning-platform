import { reviewCode } from "@/lib/ai/agents/review";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
} from "@/lib/db/attempts";

export const runtime = "nodejs";

/**
 * Gate 4 post-pass review — deterministic AST findings (from the in-browser
 * worker) + AI Java→Python Rosetta idiom feedback.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      code?: string;
      astFindings?: string[];
      sourceLanguage?: string;
    };
    if (!body.attemptId || !body.code) {
      return Response.json(
        { error: "attemptId and code required" },
        { status: 400 },
      );
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    if (attempt.state !== "REVIEW" && attempt.state !== "DEFEND") {
      return Response.json(
        { error: `Review runs after tests pass (current: ${attempt.state})` },
        { status: 409 },
      );
    }
    const problem = await loadProblemOr404(attempt.problemSlug);

    const result = await reviewCode({
      problemTitle: problem.title,
      code: body.code,
      astFindings: Array.isArray(body.astFindings) ? body.astFindings : [],
      sourceLanguage: body.sourceLanguage ?? "java",
    });

    await pushTrace(
      attempt.id,
      `REVIEW readability=${result.readabilityScore} idioms=${result.idioms.length}`,
    );
    return Response.json({ result, state: attempt.state });
  } catch (err) {
    return jsonError(err);
  }
}
