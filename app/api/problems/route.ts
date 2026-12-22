import { listModules, listProblems, dbMode } from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

export async function GET() {
  try {
    const [problems, modules] = await Promise.all([listProblems(), listModules()]);
    return Response.json({ problems, modules, mode: dbMode() });
  } catch (err) {
    return jsonError(err);
  }
}
