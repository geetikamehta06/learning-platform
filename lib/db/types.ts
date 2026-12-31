import type { GateState, AttemptMode, FsmContext } from "../fsm";

export interface PublicTest {
  args: unknown[];
  expected: unknown;
}

export interface ReferenceMaterial {
  /** L2+ pattern label, e.g. "hash-map-lookup". */
  pattern: string;
  /** L3+ state transition (words/high-level pseudocode). */
  stateTransition: string;
  /** L4 minimal snippet — server-only, never sent for L1–L2. */
  snippet: string;
  /** Full reference solution — server-only, RLS deny-all. */
  solutionCode: string;
}

export interface Problem {
  slug: string;
  title: string;
  moduleSlug: string;
  difficulty: "basic" | "medium" | "hard";
  /** Own wording — never copied from source sheets. */
  statementSummary: string;
  entryFunction: string;
  publicTests: PublicTest[];
  submitTests: PublicTest[];
  /** Blank-fill skeleton for Critical-Line Speedrun (row 5). */
  speedrunSkeleton?: {
    blanks: string[];
    /** Indices into blanks that are "critical" (checked strictly). */
    critical: number[];
  };
  /** Server-only. Never serialized to the browser. */
  reference?: ReferenceMaterial;
  /** Auto-problem builder provenance. */
  problemKind?: "function" | "class";
  sourceCompany?: string | null;
  sourceUrl?: string | null;
  reportedDate?: string | null;
  isGenerated?: boolean;
}

export interface CurriculumModule {
  slug: string;
  tier: "basic" | "core" | "pro";
  displayOrder: number;
  title: string;
}

export interface Attempt {
  id: string;
  userId: string | null;
  problemSlug: string;
  state: GateState;
  mode: AttemptMode;
  ctx: FsmContext;
  draftCode: string | null;
  hintsUsed: number;
  independenceScore: number;
  gateTrace: string[];
  startedAt: string;
  completedAt: string | null;
  /** M4: hidden-topic mode — topic badge masked until Gate 2 passes. */
  blindMode?: boolean;
}

export interface GateEventRow {
  attemptId: string;
  gate: string;
  payload: unknown;
  at: string;
}

export interface WeaknessTagRow {
  attemptId: string;
  tag: string;
  evidence: unknown;
}

export interface DrillRow {
  id: string;
  userId: string | null;
  tag: string;
  drillPayload: unknown;
  dueAt: string;
  completedAt: string | null;
}

// ── M4: company intel + learning features ────────────────────────────────────

export interface CompanyRow {
  slug: string;
  name: string;
  priorityTier: number;
  targetRoles: string[];
}

export type RoleLevel = "SDE-1" | "SDE-2" | "AI Engineer" | "Other";
export type SourceTier = "verified" | "candidate_reported";

export interface CompanyQuestionRow {
  id: string;
  companySlug: string;
  roleLevel: RoleLevel;
  rawTitle: string;
  pattern: string | null;
  difficulty: "basic" | "medium" | "hard" | null;
  importanceScore: number;
  mentionCount: number;
  sourceUrl: string | null;
  reportedDate: string | null;
  sourceTier: SourceTier;
  linkedProblemSlug: string | null;
}

export interface IntelSyncRunRow {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  queriesUsed: number;
  newItems: number;
  status: "running" | "success" | "failed";
}

export type TrafficLight = "red" | "yellow" | "green";

export interface RecallCardRow {
  id: string;
  userId: string | null;
  problemSlug: string;
  trafficLight: TrafficLight;
  fsrsState: Record<string, unknown>;
  dueAt: string;
  lastReviewedAt: string | null;
}

export interface ConceptDrillRow {
  slug: string;
  title: string;
  conceptTag: string;
  prerequisiteSlugs: string[];
  starterCode: string;
  tests: PublicTest[];
  javaEquivalent: string | null;
}

export interface ConceptProgressRow {
  userId: string | null;
  conceptSlug: string;
  mode: "learning" | "practice";
  passed: boolean;
  completedAt: string;
}

export interface TopicCheckpointRow {
  id: string;
  userId: string | null;
  topicSlug: string;
  score: number;
  passed: boolean;
  completedAt: string;
}

export interface ClinicCaseRow {
  id: string;
  kind: "broken_code" | "ai_patch";
  problemSlug: string | null;
  title: string;
  buggyCode: string;
  patchDiff: string | null;
  failingTest: PublicTest;
  expectedBugReason: string;
  difficulty: "basic" | "medium" | "hard";
}
