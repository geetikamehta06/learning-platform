import { getProblem, toPublicProblem } from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

type Params = { params: Promise<{ slug: string }> };

/** Public problem payload — reference solution stripped server-side. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const { slug } = await params;
    const problem = await getProblem(slug);
    if (!problem) return Response.json({ error: "Not found" }, { status: 404 });
    return Response.json({ problem: toPublicProblem(problem) });
  } catch (err) {
    return jsonError(err);
  }
}
