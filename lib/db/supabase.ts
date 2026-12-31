import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Attempt,
  ClinicCaseRow,
  CompanyQuestionRow,
  CompanyRow,
  ConceptDrillRow,
  ConceptProgressRow,
  CurriculumModule,
  DrillRow,
  GateEventRow,
  IntelSyncRunRow,
  Problem,
  RecallCardRow,
  TopicCheckpointRow,
  WeaknessTagRow,
} from "./types";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_SECRET_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
}

/** Server-side client — service role key, never exposed to the browser. */
export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    throw new Error("Supabase is not configured (set SUPABASE_SECRET_KEY)");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Reference solutions live in `problem_solutions` with RLS deny-all to
 * clients (see supabase/migrations). Admin key reads them server-side only;
 * they are stripped by `toPublicProblem` before any API response.
 */
export const supabaseStore = {
  async listModules(): Promise<CurriculumModule[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("curriculum_modules")
      .select("*")
      .order("displayOrder");
    if (error) throw error;
    return (data ?? []) as CurriculumModule[];
  },

  async getProblem(slug: string): Promise<Problem | null> {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("problems")
      .select("*, problem_solutions(*)")
      .eq("slug", slug)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const { problem_solutions, ...rest } = data as Record<string, unknown> & {
      problem_solutions?: Record<string, unknown> | null;
    };
    const solution = problem_solutions;
    return {
      ...(rest as unknown as Problem),
      reference: solution
        ? {
            pattern: String(solution.pattern ?? ""),
            stateTransition: String(solution.stateTransition ?? ""),
            snippet: String(solution.snippet ?? ""),
            solutionCode: String(solution.solutionCode ?? ""),
          }
        : undefined,
    };
  },

  async listProblems(): Promise<Problem[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("problems")
      .select("slug, title, moduleSlug, difficulty, statementSummary");
    if (error) throw error;
    return (data ?? []) as unknown as Problem[];
  },

  async getAttempt(id: string): Promise<Attempt | null> {
    const { data, error } = await getSupabaseAdmin()
      .from("attempts")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return (data as unknown as Attempt) ?? null;
  },

  async saveAttempt(attempt: Attempt): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("attempts")
      .upsert(attempt as unknown as Record<string, unknown>);
    if (error) throw error;
  },

  async appendEvent(row: GateEventRow): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("gate_events")
      .insert(row as unknown as Record<string, unknown>);
    if (error) throw error;
  },

  async listEvents(attemptId: string): Promise<GateEventRow[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("gate_events")
      .select("*")
      .eq("attemptId", attemptId)
      .order("at");
    if (error) throw error;
    return (data ?? []) as GateEventRow[];
  },

  async addWeaknessTags(rows: WeaknessTagRow[]): Promise<void> {
    if (rows.length === 0) return;
    const { error } = await getSupabaseAdmin()
      .from("weakness_tags")
      .insert(rows as unknown as Record<string, unknown>[]);
    if (error) throw error;
  },

  async addDrill(row: DrillRow): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("drill_queue")
      .insert(row as unknown as Record<string, unknown>);
    if (error) throw error;
  },

  async listDrills(userId: string | null): Promise<DrillRow[]> {
    if (!userId) return [];
    const { data, error } = await getSupabaseAdmin()
      .from("drill_queue")
      .select("*")
      .eq("userId", userId);
    if (error) throw error;
    return (data ?? []) as DrillRow[];
  },

  // ── M4: company intel + learning features ──────────────────────────────────

  async listCompanies(): Promise<CompanyRow[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("companies")
      .select("*")
      .order("priorityTier");
    if (error) throw error;
    return (data ?? []) as CompanyRow[];
  },

  async listCompanyQuestions(filter?: {
    companySlug?: string;
    roleLevel?: string;
    limit?: number;
  }): Promise<CompanyQuestionRow[]> {
    let query = getSupabaseAdmin()
      .from("companyQuestions")
      .select("*")
      .order("importanceScore", { ascending: false });
    if (filter?.companySlug) query = query.eq("companySlug", filter.companySlug);
    if (filter?.roleLevel) query = query.eq("roleLevel", filter.roleLevel);
    if (filter?.limit) query = query.limit(filter.limit);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as CompanyQuestionRow[];
  },

  async upsertCompanyQuestion(row: Omit<CompanyQuestionRow, "id">): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("companyQuestions")
      .upsert(row as unknown as Record<string, unknown>, {
        onConflict: "companySlug,rawTitle",
        ignoreDuplicates: false,
      });
    if (error) throw error;
  },

  async recordIntelSyncRun(
    run: Pick<IntelSyncRunRow, "queriesUsed" | "newItems" | "status"> & {
      finishedAt?: string;
    },
  ): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("intelSyncRuns")
      .insert(run as unknown as Record<string, unknown>);
    if (error) throw error;
  },

  async listRecallDue(userId: string | null): Promise<RecallCardRow[]> {
    // null = all users (anonymous dashboard mode; server-side service role only).
    let query = getSupabaseAdmin()
      .from("recallCards")
      .select("*")
      .lte("dueAt", new Date().toISOString())
      .order("dueAt");
    if (userId) query = query.eq("userId", userId);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as RecallCardRow[];
  },

  async saveRecallReview(
    id: string,
    review: { fsrsState: Record<string, unknown>; dueAt: string; lastReviewedAt: string },
  ): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("recallCards")
      .update(review)
      .eq("id", id);
    if (error) throw error;
  },

  async upsertRecallCard(card: Omit<RecallCardRow, "id"> & { id?: string }): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("recallCards")
      .upsert(card as unknown as Record<string, unknown>, {
        onConflict: "userId,problemSlug",
      });
    if (error) throw error;
  },

  async listConceptDrills(): Promise<ConceptDrillRow[]> {
    const { data, error } = await getSupabaseAdmin().from("conceptDrills").select("*");
    if (error) throw error;
    return (data ?? []) as ConceptDrillRow[];
  },

  async getConceptProgress(userId: string | null): Promise<ConceptProgressRow[]> {
    if (!userId) return [];
    const { data, error } = await getSupabaseAdmin()
      .from("conceptProgress")
      .select("*")
      .eq("userId", userId);
    if (error) throw error;
    return (data ?? []) as ConceptProgressRow[];
  },

  async saveConceptProgress(row: ConceptProgressRow): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("conceptProgress")
      .upsert(row as unknown as Record<string, unknown>, {
        onConflict: "userId,conceptSlug",
      });
    if (error) throw error;
  },

  async saveCheckpoint(row: Omit<TopicCheckpointRow, "id">): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from("topicCheckpoints")
      .insert(row as unknown as Record<string, unknown>);
    if (error) throw error;
  },

  async listCheckpoints(userId: string | null): Promise<TopicCheckpointRow[]> {
    if (!userId) return [];
    const { data, error } = await getSupabaseAdmin()
      .from("topicCheckpoints")
      .select("*")
      .eq("userId", userId)
      .order("completedAt", { ascending: false });
    if (error) throw error;
    return (data ?? []) as TopicCheckpointRow[];
  },

  async listClinicCases(kind?: "broken_code" | "ai_patch"): Promise<ClinicCaseRow[]> {
    let query = getSupabaseAdmin().from("clinicCases").select("*");
    if (kind) query = query.eq("kind", kind);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as ClinicCaseRow[];
  },

  async insertGeneratedProblem(input: {
    problem: Problem;
    reference: NonNullable<Problem["reference"]>;
  }): Promise<void> {
    const admin = getSupabaseAdmin();
    const { reference, problem } = input;
    const { reference: _ref, ...problemCols } = problem;
    const { error: pErr } = await admin.from("problems").upsert({
      ...problemCols,
      problemKind: problem.problemKind ?? "function",
      isGenerated: true,
    });
    if (pErr) throw pErr;
    const { error: sErr } = await admin.from("problem_solutions").upsert({
      problemSlug: problem.slug,
      ...reference,
    });
    if (sErr) throw sErr;
  },

  async listAttemptsForStats(): Promise<
    Pick<Attempt, "id" | "problemSlug" | "state" | "independenceScore" | "startedAt" | "completedAt">[]
  > {
    const { data, error } = await getSupabaseAdmin()
      .from("attempts")
      .select("id, problemSlug, state, independenceScore, startedAt, completedAt");
    if (error) throw error;
    return (data ?? []) as unknown as Pick<
      Attempt,
      "id" | "problemSlug" | "state" | "independenceScore" | "startedAt" | "completedAt"
    >[];
  },

  async listWeaknessTagCounts(): Promise<{ tag: string; count: number }[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("weakness_tags")
      .select("tag");
    if (error) throw error;
    const counts = new Map<string, number>();
    for (const row of (data ?? []) as { tag: string }[]) {
      counts.set(row.tag, (counts.get(row.tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  },

  async listEventDays(): Promise<string[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("gate_events")
      .select("at");
    if (error) throw error;
    const days = new Set<string>();
    for (const row of (data ?? []) as { at: string }[]) {
      days.add(row.at.slice(0, 10));
    }
    return [...days].sort();
  },
};
