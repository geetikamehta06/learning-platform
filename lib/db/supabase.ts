import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Attempt,
  CurriculumModule,
  DrillRow,
  GateEventRow,
  Problem,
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
      .order("display_order");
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
            stateTransition: String(solution.state_transition ?? ""),
            snippet: String(solution.snippet ?? ""),
            solutionCode: String(solution.solution_code ?? ""),
          }
        : undefined,
    };
  },

  async listProblems(): Promise<Problem[]> {
    const { data, error } = await getSupabaseAdmin()
      .from("problems")
      .select("slug, title, module_slug, difficulty, statement_summary");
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
      .eq("attempt_id", attemptId)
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
      .eq("user_id", userId);
    if (error) throw error;
    return (data ?? []) as DrillRow[];
  },
};
