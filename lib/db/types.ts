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
