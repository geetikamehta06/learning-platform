import {
  listConceptDrills,
  getConceptProgress,
  saveConceptProgress,
} from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

/** GET: list concept drills + user progress. */
export async function GET() {
  try {
    const [drills, progress] = await Promise.all([
      listConceptDrills(),
      getConceptProgress(null),
    ]);
    return Response.json({ drills, progress });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST: save concept progress (learning or practice mode). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      conceptSlug?: string;
      mode?: "learning" | "practice";
      passed?: boolean;
    };
    if (!body.conceptSlug || typeof body.passed !== "boolean") {
      return Response.json({ error: "conceptSlug and passed required" }, { status: 400 });
    }

    await saveConceptProgress({
      userId: null,
      conceptSlug: body.conceptSlug,
      mode: body.mode ?? "practice",
      passed: body.passed,
      completedAt: new Date().toISOString(),
    });

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
