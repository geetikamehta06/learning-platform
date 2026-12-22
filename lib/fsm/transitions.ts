import {
  type AttemptMode,
  type FsmContext,
  type GateEvent,
  type GateState,
  LIMITS,
  type TransitionResult,
} from "./types";

const TABLE: Partial<
  Record<GateState, Partial<Record<GateEvent, GateState>>>
> = {
  IDLE: { START: "DECONSTRUCT" },
  DECONSTRUCT: { RUBRIC_PASS: "THINK", GATE_OVERRIDE_PENALTY: "THINK" },
  THINK: { THINK_PASS: "CODING", GATE_OVERRIDE_PENALTY: "CODING" },
  CODING: { TESTS_PASS: "REVIEW" },
  REVIEW: { REVIEW_PASS: "DEFEND" },
  DEFEND: { DEFEND_PASS: "POSTMORTEM" },
  POSTMORTEM: { POSTMORTEM_COMPLETE: "DONE" },
};

const FAIL_EVENTS: Partial<Record<GateEvent, GateState>> = {
  RUBRIC_FAIL: "DECONSTRUCT",
  THINK_FAIL: "THINK",
};

const STAY_EVENTS: ReadonlySet<GateEvent> = new Set<GateEvent>([
  "HINT_REQUESTED",
]);

const ROUND_GATED: ReadonlySet<GateEvent> = new Set<GateEvent>([
  "RUBRIC_PASS",
  "RUBRIC_FAIL",
  "THINK_PASS",
  "THINK_FAIL",
  "GATE_OVERRIDE_PENALTY",
]);

function clone(ctx: FsmContext): FsmContext {
  return { ...ctx };
}

export function initialContext(mode: AttemptMode = "standard"): FsmContext {
  return { socraticRound: 0, hintLevel: 0, overrideUsed: false, mode };
}

export function applyEvent(
  state: GateState,
  event: GateEvent,
  ctx: FsmContext,
): TransitionResult {
  const next = clone(ctx);

  if (state === "DONE") {
    return { ok: false, state, ctx: next, error: "Attempt already completed" };
  }

  if (ROUND_GATED.has(event) && next.socraticRound >= LIMITS.MAX_SOCRATIC_ROUNDS && event !== "GATE_OVERRIDE_PENALTY") {
    // Rounds exhausted: only the escape hatch may advance the gate.
    return {
      ok: false,
      state,
      ctx: next,
      error: "Socratic rounds exhausted — use GATE_OVERRIDE_PENALTY (recorded in Independence Score)",
    };
  }

  switch (event) {
    case "HINT_REQUESTED": {
      if (next.mode === "mock") {
        return { ok: false, state, ctx: next, error: "Hints are locked in mock mode" };
      }
      if (state !== "DECONSTRUCT" && state !== "THINK" && state !== "CODING") {
        return { ok: false, state, ctx: next, error: `Hints unavailable in state ${state}` };
      }
      if (next.hintLevel >= LIMITS.MAX_HINT_LEVEL) {
        return { ok: false, state, ctx: next, error: "Hint ladder exhausted (L4)" };
      }
      next.hintLevel += 1;
      return { ok: true, state, ctx: next };
    }

    case "GATE_OVERRIDE_PENALTY": {
      if (next.mode === "mock") {
        return { ok: false, state, ctx: next, error: "Escape hatch is locked in mock mode" };
      }
      if (state !== "DECONSTRUCT" && state !== "THINK") {
        return { ok: false, state, ctx: next, error: `Override not available in state ${state}` };
      }
      if (next.socraticRound < LIMITS.MAX_SOCRATIC_ROUNDS) {
        return {
          ok: false,
          state,
          ctx: next,
          error: `Override opens after ${LIMITS.MAX_SOCRATIC_ROUNDS} failed rounds (current: ${next.socraticRound})`,
        };
      }
      if (next.overrideUsed) {
        return { ok: false, state, ctx: next, error: "Override already used" };
      }
      next.overrideUsed = true;
      const target = TABLE[state]?.[event];
      if (!target) return { ok: false, state, ctx: next, error: "No transition" };
      return { ok: true, state: target, ctx: next };
    }

    case "RUBRIC_FAIL":
    case "THINK_FAIL": {
      const target = FAIL_EVENTS[event];
      if (target !== state) {
        return { ok: false, state, ctx: next, error: `${event} invalid in state ${state}` };
      }
      next.socraticRound += 1;
      return { ok: true, state, ctx: next };
    }

    default: {
      if (STAY_EVENTS.has(event)) {
        return { ok: false, state, ctx: next, error: `${event} handled separately` };
      }
      const target = TABLE[state]?.[event];
      if (!target) {
        return { ok: false, state, ctx: next, error: `Event ${event} not allowed in state ${state}` };
      }
      if (event === "RUBRIC_PASS" || event === "THINK_PASS") {
        next.socraticRound = 0;
      }
      return { ok: true, state: target, ctx: next };
    }
  }
}

/** Gate that is currently blocking progress (for UI + analytics). */
export function activeGate(state: GateState): number | null {
  switch (state) {
    case "DECONSTRUCT":
      return 1;
    case "THINK":
      return 2;
    case "CODING":
      return 4;
    case "REVIEW":
      return 4;
    case "DEFEND":
      return 4.5;
    case "POSTMORTEM":
      return 5;
    default:
      return null;
  }
}

export function isEditorUnlocked(state: GateState): boolean {
  return state === "CODING" || state === "REVIEW" || state === "DEFEND" || state === "POSTMORTEM" || state === "DONE";
}
