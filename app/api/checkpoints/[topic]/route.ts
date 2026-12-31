import { listCheckpoints, saveCheckpoint } from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

type Params = { params: Promise<{ topic: string }> };

/** GET: list checkpoint results for a topic. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const { topic } = await params;
    const all = await listCheckpoints(null);
    const topicCheckpoints = all.filter((c) => c.topicSlug === topic);
    return Response.json({ checkpoints: topicCheckpoints });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST: save a checkpoint result for a topic. */
export async function POST(request: Request, { params }: Params) {
  try {
    const { topic } = await params;
    const body = (await request.json()) as {
      score?: number;
      passed?: boolean;
    };
    if (typeof body.score !== "number" || typeof body.passed !== "boolean") {
      return Response.json({ error: "score and passed required" }, { status: 400 });
    }

    await saveCheckpoint({
      userId: null,
      topicSlug: topic,
      score: body.score,
      passed: body.passed,
      completedAt: new Date().toISOString(),
    });

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
