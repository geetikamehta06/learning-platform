import { generateDrill } from "@/lib/ai/agents/drill";
import { jsonError, loadAttemptOr404, loadProblemOr404 } from "@/lib/db/attempts";
import { addDrill } from "@/lib/db";
import type { WeaknessTag } from "@/lib/ai/agents/postmortem";
import { randomUUID } from "crypto";
import { fsrs, Rating } from "ts-fsrs";

export const runtime = "nodejs";

/** Micro-drill generator → FSRS-scheduled drill queue entry. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      attemptId?: string;
      tag?: WeaknessTag;
      seed?: string;
    };
    if (!body.attemptId || !body.tag) {
      return Response.json(
        { error: "attemptId and tag required" },
        { status: 400 },
      );
    }
    const attempt = await loadAttemptOr404(body.attemptId);
    const problem = await loadProblemOr404(attempt.problemSlug);

    const drill = await generateDrill({
      tag: body.tag,
      problemTitle: problem.title,
      seed: body.seed,
    });

    // FSRS initial schedule — first review due per Good grade.
    const scheduler = fsrs();
    const now = new Date();
    const recordLog = scheduler.repeat(
      {
        due: now,
        stability: 0,
        difficulty: 0,
        scheduled_days: 0,
        learning_steps: 0,
        reps: 0,
        lapses: 0,
        state: 0,
      },
      now,
    );
    const dueAt = recordLog[Rating.Good].card.due.toISOString();

    await addDrill({
      id: randomUUID(),
      userId: attempt.userId,
      tag: body.tag,
      drillPayload: drill,
      dueAt,
      completedAt: null,
    });

    return Response.json({ drill, dueAt });
  } catch (err) {
    return jsonError(err);
  }
}
