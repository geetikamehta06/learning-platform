import {
  listCompanies,
  listCompanyQuestions,
  upsertCompanyQuestion,
} from "@/lib/db";
import type { CompanyQuestionRow } from "@/lib/db/types";
import { jsonError } from "@/lib/db/attempts";

export const runtime = "nodejs";

/** GET: list companies + company questions (Important + Latest blocks). */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const companySlug = searchParams.get("companySlug") || undefined;
    const roleLevel = searchParams.get("roleLevel") || undefined;
    const limit = searchParams.get("limit")
      ? parseInt(searchParams.get("limit")!, 10)
      : undefined;

    const [companies, questions] = await Promise.all([
      listCompanies(),
      listCompanyQuestions({ companySlug, roleLevel, limit }),
    ]);

    return Response.json({ companies, questions });
  } catch (err) {
    return jsonError(err);
  }
}

/** POST: ingest a single company question (used by the Paste Any Question flow or sync). */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      companySlug?: string;
      roleLevel?: string;
      rawTitle?: string;
      pattern?: string | null;
      difficulty?: string | null;
      importanceScore?: number;
      mentionCount?: number;
      sourceUrl?: string | null;
      reportedDate?: string | null;
      sourceTier?: "verified" | "candidate_reported";
    };
    if (!body.companySlug || !body.rawTitle) {
      return Response.json(
        { error: "companySlug and rawTitle required" },
        { status: 400 },
      );
    }

    await upsertCompanyQuestion({
      companySlug: body.companySlug,
      roleLevel: (body.roleLevel ?? "SDE-1") as CompanyQuestionRow["roleLevel"],
      rawTitle: body.rawTitle,
      pattern: body.pattern ?? null,
      difficulty: (body.difficulty ?? null) as CompanyQuestionRow["difficulty"],
      importanceScore: body.importanceScore ?? 0,
      mentionCount: body.mentionCount ?? 1,
      sourceUrl: body.sourceUrl ?? null,
      reportedDate: body.reportedDate ?? null,
      sourceTier: body.sourceTier ?? "candidate_reported",
      linkedProblemSlug: null,
    });

    return Response.json({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
