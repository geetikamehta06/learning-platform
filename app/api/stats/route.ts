import { getDashboardStats } from "@/lib/db/stats";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

/** Aggregated dashboard stats: streak, independence, topic mastery, failure tags. */
export async function GET() {
  try {
    const stats = await getDashboardStats();
    return Response.json({ stats });
  } catch (err) {
    return jsonError(err);
  }
}
