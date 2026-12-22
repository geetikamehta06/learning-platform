import { jsonError, loadAttemptOr404 } from "@/lib/db/attempts";
import { saveAttempt } from "@/lib/db";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const attempt = await loadAttemptOr404(id);
    return Response.json({ attempt });
  } catch (err) {
    return jsonError(err);
  }
}

/** Draft auto-save — closing a tab never loses progress. */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const attempt = await loadAttemptOr404(id);
    const body = (await request.json()) as {
      draftCode?: string;
      independenceScore?: number;
    };
    if (typeof body.draftCode === "string") {
      attempt.draftCode = body.draftCode.slice(0, 50_000);
    }
    if (typeof body.independenceScore === "number") {
      attempt.independenceScore = Math.max(
        0,
        Math.min(100, body.independenceScore),
      );
    }
    await saveAttempt(attempt);
    return Response.json({ attempt });
  } catch (err) {
    return jsonError(err);
  }
}
