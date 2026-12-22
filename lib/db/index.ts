import "server-only";
import { localStore } from "./local";
import { isSupabaseConfigured, supabaseStore } from "./supabase";
import type {
  Attempt,
  CurriculumModule,
  DrillRow,
  GateEventRow,
  Problem,
  WeaknessTagRow,
} from "./types";
import { SEED_MODULES, SEED_PROBLEMS } from "./seed";

/**
 * DB facade — Supabase when configured, local JSON store otherwise
 * (dev smoke works with zero credentials).
 */
const supabaseMode = isSupabaseConfigured();

export function dbMode(): "supabase" | "local" {
  return supabaseMode ? "supabase" : "local";
}

export async function listModules(): Promise<CurriculumModule[]> {
  return supabaseMode ? supabaseStore.listModules() : Promise.resolve(SEED_MODULES);
}

/** Always includes server-only `reference` — callers must strip before responding. */
export async function getProblem(slug: string): Promise<Problem | null> {
  if (supabaseMode) return supabaseStore.getProblem(slug);
  return Promise.resolve(SEED_PROBLEMS.find((p) => p.slug === slug) ?? null);
}

export async function listProblems(): Promise<
  Pick<
    Problem,
    "slug" | "title" | "moduleSlug" | "difficulty" | "statementSummary"
  >[]
> {
  if (supabaseMode) return supabaseStore.listProblems();
  return Promise.resolve(
    SEED_PROBLEMS.map(({ slug, title, moduleSlug, difficulty, statementSummary }) => ({
      slug,
      title,
      moduleSlug,
      difficulty,
      statementSummary,
    })),
  );
}

export async function getAttempt(id: string): Promise<Attempt | null> {
  return supabaseMode ? supabaseStore.getAttempt(id) : localStore.getAttempt(id);
}

export async function saveAttempt(attempt: Attempt): Promise<void> {
  return supabaseMode
    ? supabaseStore.saveAttempt(attempt)
    : localStore.saveAttempt(attempt);
}

export async function appendEvent(row: GateEventRow): Promise<void> {
  return supabaseMode ? supabaseStore.appendEvent(row) : localStore.appendEvent(row);
}

export async function listEvents(attemptId: string): Promise<GateEventRow[]> {
  return supabaseMode ? supabaseStore.listEvents(attemptId) : localStore.listEvents(attemptId);
}

export async function addWeaknessTags(rows: WeaknessTagRow[]): Promise<void> {
  return supabaseMode
    ? supabaseStore.addWeaknessTags(rows)
    : localStore.addWeaknessTags(rows);
}

export async function addDrill(row: DrillRow): Promise<void> {
  return supabaseMode ? supabaseStore.addDrill(row) : localStore.addDrill(row);
}

export async function listDrills(userId: string | null): Promise<DrillRow[]> {
  return supabaseMode ? supabaseStore.listDrills(userId) : localStore.listDrills(userId);
}

/** Strip server-only fields before any API response reaches the browser. */
export function toPublicProblem(problem: Problem): Omit<Problem, "reference"> {
  const rest = { ...problem } as Partial<Problem>;
  delete rest.reference;
  return rest as Omit<Problem, "reference">;
}
