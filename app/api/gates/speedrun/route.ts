import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
} from "@/lib/db/attempts";

export const runtime = "nodejs";

function normalize(line: string): string {
  return line.replace(/\s+/g, "").toLowerCase();
}

/**
 * Row 5 — Critical-Line Speedrun (Gate 3 alt). Deterministic check, zero LLM
 * cost: learner fills the critical lines of the provided skeleton.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      fills?: string[];
    };
    if (!body.attemptId || !Array.isArray(body.fills)) {
      return Response.json(
        { error: "attemptId and fills required" },
        { status: 400 },
      );
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    const problem = await loadProblemOr404(attempt.problemSlug);
    const skeleton = problem.speedrunSkeleton;
    if (!skeleton) {
      return Response.json(
        { error: "This problem has no speedrun skeleton" },
        { status: 409 },
      );
    }

    const perLine: {
      index: number;
      expected: string;
      given: string;
      passed: boolean;
    }[] = skeleton.critical.map((idx: number) => {
      const expected = skeleton.blanks[idx] ?? "";
      const given = body.fills?.[idx] ?? "";
      return {
        index: idx,
        expected,
        given,
        passed: normalize(expected) === normalize(given),
      };
    });
    const passed = perLine.every((l) => l.passed);

    await pushTrace(
      attempt.id,
      `SPEEDRUN ${passed ? "PASS" : "FAIL"} lines=${perLine.filter((l) => l.passed).length}/${perLine.length}`,
    );
    return Response.json({ passed, perLine, state: attempt.state });
  } catch (err) {
    return jsonError(err);
  }
}
