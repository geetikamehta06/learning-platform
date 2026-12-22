import { diagnose } from "@/lib/ai/agents/postmortem";
import {
  jsonError,
  loadAttemptOr404,
  loadProblemOr404,
  pushTrace,
  transition,
} from "@/lib/db/attempts";
import { addWeaknessTags } from "@/lib/db";

export const runtime = "nodejs";

/** Gate 5 — Post-mortem diagnostician → typed weakness tags. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      gateTrace?: string[];
      finalCode?: string;
    };
    if (!body.attemptId) {
      return Response.json({ error: "attemptId required" }, { status: 400 });
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    if (attempt.state !== "POSTMORTEM") {
      return Response.json(
        { error: `Post-mortem runs in POSTMORTEM (current: ${attempt.state})` },
        { status: 409 },
      );
    }
    const problem = await loadProblemOr404(attempt.problemSlug);

    const gateTrace = body.gateTrace ?? attempt.gateTrace;
    const finalCode = body.finalCode ?? attempt.draftCode ?? "";

    const result = await diagnose({
      problemTitle: problem.title,
      gateTrace: gateTrace.join("\n").slice(-6000),
      finalCode,
      hintsUsed: attempt.hintsUsed,
    });

    await addWeaknessTags(
      result.tags.map((tag) => ({
        attemptId: attempt.id,
        tag,
        evidence:
          result.evidence.find((e) => e.tag === tag)?.detail ?? result.takeaway,
      })),
    );

    const { state } = await transition(attempt.id, "POSTMORTEM_COMPLETE");
    await pushTrace(attempt.id, `POSTMORTEM tags=${result.tags.join(",")}`);
    return Response.json({ result, state });
  } catch (err) {
    return jsonError(err);
  }
}
