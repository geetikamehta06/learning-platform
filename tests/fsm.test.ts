import { describe, expect, it } from "vitest";
import {
  activeGate,
  applyEvent,
  initialContext,
  isEditorUnlocked,
  LIMITS,
  type GateState,
} from "../lib/fsm";

describe("FSM happy path", () => {
  it("walks IDLE → … → DONE", () => {
    let state: GateState = "IDLE";
    let ctx = initialContext();
    const steps = [
      "START",
      "RUBRIC_PASS",
      "THINK_PASS",
      "TESTS_PASS",
      "REVIEW_PASS",
      "DEFEND_PASS",
      "POSTMORTEM_COMPLETE",
    ] as const;
    for (const event of steps) {
      const r = applyEvent(state, event, ctx);
      expect(r.ok, `${event} from ${state}: ${r.error}`).toBe(true);
      state = r.state;
      ctx = r.ctx;
    }
    expect(state).toBe("DONE");
  });

  it("keeps editor locked until THINK_PASS", () => {
    let state: GateState = "IDLE";
    let ctx = initialContext();
    const r1 = applyEvent(state, "START", ctx);
    state = r1.state;
    ctx = r1.ctx;
    expect(isEditorUnlocked(state)).toBe(false);
    const r2 = applyEvent(state, "RUBRIC_PASS", ctx);
    expect(isEditorUnlocked(r2.state)).toBe(false);
    const r3 = applyEvent(r2.state, "THINK_PASS", r2.ctx);
    expect(isEditorUnlocked(r3.state)).toBe(true);
  });
});

describe("FSM anti-spoiler limits", () => {
  it("blocks rubric pass after 2 failed rounds (escape hatch only)", () => {
    let state: GateState = "DECONSTRUCT";
    let ctx = initialContext();
    for (let i = 0; i < LIMITS.MAX_SOCRATIC_ROUNDS; i++) {
      const r = applyEvent(state, "RUBRIC_FAIL", ctx);
      expect(r.ok).toBe(true);
      state = r.state;
      ctx = r.ctx;
    }
    const blocked = applyEvent(state, "RUBRIC_PASS", ctx);
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain("GATE_OVERRIDE_PENALTY");
  });

  it("override requires max rounds, works once, advances gate", () => {
    let state: GateState = "DECONSTRUCT";
    let ctx = initialContext();
    // Too early
    const early = applyEvent(state, "GATE_OVERRIDE_PENALTY", ctx);
    expect(early.ok).toBe(false);
    for (let i = 0; i < LIMITS.MAX_SOCRATIC_ROUNDS; i++) {
      const r = applyEvent(state, "RUBRIC_FAIL", ctx);
      state = r.state;
      ctx = r.ctx;
    }
    const ok = applyEvent(state, "GATE_OVERRIDE_PENALTY", ctx);
    expect(ok.ok).toBe(true);
    expect(ok.state).toBe("THINK");
    expect(ok.ctx.overrideUsed).toBe(true);
    const twice = applyEvent("DECONSTRUCT", "GATE_OVERRIDE_PENALTY", {
      ...ok.ctx,
      socraticRound: 2,
    });
    expect(twice.ok).toBe(false);
  });

  it("caps hint ladder at L4 and locks hints in mock mode", () => {
    let ctx = initialContext();
    for (let i = 1; i <= LIMITS.MAX_HINT_LEVEL; i++) {
      const r = applyEvent("CODING", "HINT_REQUESTED", ctx);
      expect(r.ok).toBe(true);
      ctx = r.ctx;
    }
    const over = applyEvent("CODING", "HINT_REQUESTED", ctx);
    expect(over.ok).toBe(false);

    const mock = initialContext("mock");
    const locked = applyEvent("CODING", "HINT_REQUESTED", mock);
    expect(locked.ok).toBe(false);
    expect(locked.error).toContain("mock");
  });

  it("rejects hints outside DECONSTRUCT/THINK/CODING", () => {
    const r = applyEvent("REVIEW", "HINT_REQUESTED", initialContext());
    expect(r.ok).toBe(false);
  });

  it("assigns gate numbers correctly", () => {
    expect(activeGate("DECONSTRUCT")).toBe(1);
    expect(activeGate("THINK")).toBe(2);
    expect(activeGate("CODING")).toBe(4);
    expect(activeGate("DEFEND")).toBe(4.5);
    expect(activeGate("POSTMORTEM")).toBe(5);
    expect(activeGate("DONE")).toBeNull();
  });
});
