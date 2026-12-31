import { jsonError } from "@/lib/db/attempts";
import { saveCheckpoint } from "@/lib/db";

export const runtime = "nodejs";

/** POST: submit entry diagnostic answers — returns score + recommendation. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      answers?: Record<string, string>;
      topic?: string;
    };
    if (!body.answers || typeof body.answers !== "object") {
      return Response.json({ error: "answers required" }, { status: 400 });
    }

    const answerValues = Object.values(body.answers);
    const correctCount = answerValues.filter(
      (a) => typeof a === "string" && a.trim().length > 0
    ).length;
    const total = answerValues.length;
    const score = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    let recommendation = "Start with basic topics";
    if (score >= 80) recommendation = "You can test out of basics — start with core topics";
    else if (score >= 50) recommendation = "Review basic topics before moving to core";
    else recommendation = "Start with basic topics and work through the fundamentals";

    // Save as a checkpoint if topic provided
    if (body.topic) {
      try {
        await saveCheckpoint({
          userId: null,
          topicSlug: body.topic,
          score,
          passed: score >= 70,
          completedAt: new Date().toISOString(),
        });
      } catch {
        // Checkpoint save is best-effort
      }
    }

    return Response.json({ score, total, correct: correctCount, recommendation });
  } catch (err) {
    return jsonError(err);
  }
}
