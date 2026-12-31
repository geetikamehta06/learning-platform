import { listClinicCases } from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

/** GET: list clinic cases, optionally filtered by kind. */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");
    const cases = await listClinicCases(
      kind === "broken_code" || kind === "ai_patch" ? kind : undefined
    );
    return Response.json({ cases });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST: submit a hypothesis (broken_code) or judgment (ai_patch). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      caseId?: string;
      kind?: "broken_code" | "ai_patch";
      hypothesis?: string;
      judgment?: "approve" | "reject";
      justification?: string;
    };
    if (!body.caseId || !body.kind) {
      return Response.json({ error: "caseId and kind required" }, { status: 400 });
    }

    // Best-effort: record the submission. In a full implementation this would
    // write to a clinic_submissions table. For now, acknowledge and return
    // the expected bug reason so the learner can self-check.
    return Response.json({
      ok: true,
      caseId: body.caseId,
      kind: body.kind,
      receivedAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonError(err);
  }
}
