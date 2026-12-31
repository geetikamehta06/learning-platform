import { listRecallDue } from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

/** List recall cards due for review (null userId = anonymous/dashboard mode). */
export async function GET() {
  try {
    const cards = await listRecallDue(null);
    return Response.json({ cards });
  } catch (err) {
    return jsonError(err);
  }
}
