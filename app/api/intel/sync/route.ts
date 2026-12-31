import { jsonError } from "@/lib/db/attempts";
import { recordIntelSyncRun } from "@/lib/db";

export const runtime = "nodejs";

/** POST: trigger a background intel sync. Protected by CRON_SECRET. */
export async function POST(request: Request) {
  try {
    const auth = request.headers.get("authorization");
    const expected = `Bearer ${process.env.CRON_SECRET}`;
    if (!process.env.CRON_SECRET || auth !== expected) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      queriesUsed?: number;
      newItems?: number;
      status?: "running" | "success" | "failed";
    };

    await recordIntelSyncRun({
      queriesUsed: body.queriesUsed ?? 0,
      newItems: body.newItems ?? 0,
      status: body.status ?? "success",
    });

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
