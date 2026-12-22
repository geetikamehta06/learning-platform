import { jsonError, transition } from "@/lib/db/attempts";
import type { GateEvent } from "@/lib/fsm";

export const runtime = "nodejs";

const ALLOWED: ReadonlySet<GateEvent> = new Set<GateEvent>([
  "TESTS_PASS",
  "REVIEW_PASS",
  "HINT_REQUESTED",
  "GATE_OVERRIDE_PENALTY",
]);

type Params = { params: Promise<{ id: string }> };

/** Generic FSM events not owned by a dedicated AI route. */
export async function POST(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const body = (await request.json()) as { event?: GateEvent };
    if (!body.event || !ALLOWED.has(body.event)) {
      return Response.json({ error: "event not allowed" }, { status: 400 });
    }
    const { state, attempt } = await transition(id, body.event);
    return Response.json({ state, attempt });
  } catch (err) {
    return jsonError(err);
  }
}
