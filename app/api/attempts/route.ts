import { createAttempt, jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      problemSlug?: string;
      mode?: "standard" | "speedrun" | "guided" | "mock";
    };
    if (!body.problemSlug) {
      return Response.json({ error: "problemSlug required" }, { status: 400 });
    }
    const attempt = await createAttempt({
      problemSlug: body.problemSlug,
      mode: body.mode,
    });
    return Response.json({ attempt });
  } catch (err) {
    return jsonError(err);
  }
}
