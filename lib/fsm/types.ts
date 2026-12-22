export type GateState =
  | "IDLE"
  | "DECONSTRUCT"
  | "THINK"
  | "CODING"
  | "REVIEW"
  | "DEFEND"
  | "POSTMORTEM"
  | "DONE";

export type GateEvent =
  | "START"
  | "RUBRIC_PASS"
  | "RUBRIC_FAIL"
  | "THINK_PASS"
  | "THINK_FAIL"
  | "HINT_REQUESTED"
  | "TESTS_PASS"
  | "REVIEW_PASS"
  | "DEFEND_PASS"
  | "POSTMORTEM_COMPLETE"
  | "GATE_OVERRIDE_PENALTY";

export type AttemptMode = "standard" | "speedrun" | "guided" | "mock";

export interface FsmContext {
  /** Failed rubric/think rounds at the current gate (max 2 before escape hatch). */
  socraticRound: number;
  /** Highest hint level requested so far (L0 = none, L4 = minimal snippet). */
  hintLevel: number;
  /** True once the escape hatch has been used on this attempt. */
  overrideUsed: boolean;
  mode: AttemptMode;
}

export interface TransitionResult {
  ok: boolean;
  state: GateState;
  ctx: FsmContext;
  error?: string;
}

export const LIMITS = {
  MAX_SOCRATIC_ROUNDS: 2,
  MAX_HINT_LEVEL: 4,
  /** Stuck detection: no progress for 10 min (Gates 1–3) → offer next hint. */
  STUCK_STALL_MS: 10 * 60 * 1000,
  /** Stuck detection: same test fails 3× (Gate 4) → offer next hint. */
  STUCK_TEST_FAILURES: 3,
} as const;

/** Hint levels → what the hint context may reveal (anti-spoiler ladder). */
export type HintLevel = 0 | 1 | 2 | 3 | 4;

export const HINT_LEVEL_LABELS: Record<HintLevel, string> = {
  0: "No hint",
  1: "L1 — Observation",
  2: "L2 — Pattern / Data structure",
  3: "L3 — State transition",
  4: "L4 — Minimal snippet",
};
