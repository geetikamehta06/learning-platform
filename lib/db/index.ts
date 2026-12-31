import "server-only";
import { localStore } from "./local";
import { isSupabaseConfigured, supabaseStore } from "./supabase";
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
import { SEED_MODULES, SEED_PROBLEMS } from "./seed";
import { SEED_COMPANIES, SEED_COMPANY_QUESTIONS } from "./company-seed";

/**
 * DB facade — Supabase when configured, local JSON store otherwise
 * (dev smoke works with zero credentials).
 *
 * Curriculum (modules + problems) always comes from code: the sheet import
 * lives in lib/db/question-bank.ts, so a fresh/empty Supabase never shows an
 * empty problem list. Supabase (when configured) stores runtime data:
 * attempts, gate events, weakness tags, drills — plus generated problems
 * from the Auto-Problem Builder (merged over the seed by slug).
 */
const supabaseMode = isSupabaseConfigured();

export function dbMode(): "supabase" | "local" {
  return supabaseMode ? "supabase" : "local";
}

export async function listModules(): Promise<CurriculumModule[]> {
  return SEED_MODULES;
}

/**
 * Seed + Supabase merge: seed rows win on slug collision (they are the
 * canonical 451 Love Babbar set); Supabase adds generated problems.
 * In local mode (no credentials) this is seed-only, unchanged behavior.
 */
export async function getProblem(slug: string): Promise<Problem | null> {
  const seed = SEED_PROBLEMS.find((p) => p.slug === slug);
  if (seed) return seed;
  if (!supabaseMode) return null;
  try {
    return await supabaseStore.getProblem(slug);
  } catch {
    return null;
  }
}

/** Always includes server-only `reference` — callers must strip before responding. */
export async function listProblems(): Promise<
  Pick<
    Problem,
    | "slug"
    | "title"
    | "moduleSlug"
    | "difficulty"
    | "statementSummary"
    | "problemKind"
    | "isGenerated"
  >[]
> {
  const seedPick = SEED_PROBLEMS.map(
    ({ slug, title, moduleSlug, difficulty, statementSummary, problemKind, isGenerated }) => ({
      slug,
      title,
      moduleSlug,
      difficulty,
      statementSummary,
      problemKind: problemKind ?? ("function" as const),
      isGenerated: isGenerated ?? false,
    }),
  );
  if (!supabaseMode) return seedPick;
  try {
    const generated = await supabaseStore.listProblems();
    const seedSlugs = new Set(seedPick.map((p) => p.slug));
    const extra = generated
      .filter((p) => !seedSlugs.has(p.slug))
      .map((p) => ({
        slug: p.slug,
        title: p.title,
        moduleSlug: p.moduleSlug,
        difficulty: p.difficulty,
        statementSummary: p.statementSummary,
        problemKind: p.problemKind ?? ("function" as const),
        isGenerated: p.isGenerated ?? true,
      }));
    return [...seedPick, ...extra];
  } catch {
    return seedPick;
  }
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
export function toPublicProblem(
  problem: Problem,
  opts?: { blind?: boolean },
): Omit<Problem, "reference"> {
  const rest = { ...problem } as Partial<Problem>;
  delete rest.reference;
  if (opts?.blind) {
    delete rest.moduleSlug;
    delete rest.title;
  }
  return rest as Omit<Problem, "reference">;
}

// ── M4 facade: company intel + learning features ─────────────────────────────

export async function listCompanies(): Promise<CompanyRow[]> {
  if (!supabaseMode) return SEED_COMPANIES;
  try {
    const rows = await supabaseStore.listCompanies();
    return rows.length > 0 ? rows : SEED_COMPANIES;
  } catch {
    return SEED_COMPANIES;
  }
}

export async function listCompanyQuestions(filter?: {
  companySlug?: string;
  roleLevel?: string;
  limit?: number;
}): Promise<CompanyQuestionRow[]> {
  const filterSeed = () => {
    let rows = SEED_COMPANY_QUESTIONS;
    if (filter?.companySlug) {
      rows = rows.filter((q) => q.companySlug === filter.companySlug);
    }
    if (filter?.roleLevel) {
      rows = rows.filter((q) => q.roleLevel === filter.roleLevel);
    }
    return filter?.limit ? rows.slice(0, filter.limit) : rows;
  };

  if (!supabaseMode) return filterSeed();
  try {
    const rows = await supabaseStore.listCompanyQuestions(filter);
    // Only fall back to starter seed when the DB table itself has no rows yet
    // (or hasn't been migrated). If unfiltered DB has rows, honor filtered empty results.
    if (rows.length > 0) return rows;
    if (filter?.companySlug || filter?.roleLevel) {
      const anyRows = await supabaseStore.listCompanyQuestions({ limit: 1 });
      if (anyRows.length > 0) return [];
    }
    return filterSeed();
  } catch {
    return filterSeed();
  }
}

export async function upsertCompanyQuestion(
  row: Omit<CompanyQuestionRow, "id">,
): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.upsertCompanyQuestion(row);
}

export async function recordIntelSyncRun(
  run: Pick<IntelSyncRunRow, "queriesUsed" | "newItems" | "status"> & {
    finishedAt?: string;
  },
): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.recordIntelSyncRun(run);
}

export async function listRecallDue(userId: string | null): Promise<RecallCardRow[]> {
  if (!supabaseMode) return [];
  try {
    return await supabaseStore.listRecallDue(userId);
  } catch {
    return [];
  }
}

export async function saveRecallReview(
  id: string,
  review: { fsrsState: Record<string, unknown>; dueAt: string; lastReviewedAt: string },
): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.saveRecallReview(id, review);
}

export async function upsertRecallCard(
  card: Omit<RecallCardRow, "id"> & { id?: string },
): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.upsertRecallCard(card);
}

export async function listConceptDrills(): Promise<ConceptDrillRow[]> {
  if (!supabaseMode) return [];
  try {
    return await supabaseStore.listConceptDrills();
  } catch {
    return [];
  }
}

export async function getConceptProgress(
  userId: string | null,
): Promise<ConceptProgressRow[]> {
  if (!supabaseMode) return [];
  try {
    return await supabaseStore.getConceptProgress(userId);
  } catch {
    return [];
  }
}

export async function saveConceptProgress(row: ConceptProgressRow): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.saveConceptProgress(row);
}

export async function saveCheckpoint(row: Omit<TopicCheckpointRow, "id">): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.saveCheckpoint(row);
}

export async function listCheckpoints(userId: string | null): Promise<TopicCheckpointRow[]> {
  if (!supabaseMode) return [];
  try {
    return await supabaseStore.listCheckpoints(userId);
  } catch {
    return [];
  }
}

export async function listClinicCases(kind?: "broken_code" | "ai_patch"): Promise<
  ClinicCaseRow[]
> {
  if (!supabaseMode) return [];
  try {
    return await supabaseStore.listClinicCases(kind);
  } catch {
    return [];
  }
}

export async function insertGeneratedProblem(input: {
  problem: Problem;
  reference: NonNullable<Problem["reference"]>;
}): Promise<void> {
  if (!supabaseMode) return;
  await supabaseStore.insertGeneratedProblem(input);
}

export async function listAttemptsForStats(): Promise<
  Pick<Attempt, "id" | "problemSlug" | "state" | "independenceScore" | "startedAt" | "completedAt">[]
> {
  if (!supabaseMode) return localStore.listAttemptsForStats();
  try {
    return await supabaseStore.listAttemptsForStats();
  } catch {
    return [];
  }
}

export async function listWeaknessTagCounts(): Promise<
  { tag: string; count: number }[]
> {
  if (!supabaseMode) return localStore.listWeaknessTagCounts();
  try {
    return await supabaseStore.listWeaknessTagCounts();
  } catch {
    return [];
  }
}

export async function listEventDays(): Promise<string[]> {
  if (!supabaseMode) return localStore.listEventDays();
  try {
    return await supabaseStore.listEventDays();
  } catch {
    return [];
  }
}
