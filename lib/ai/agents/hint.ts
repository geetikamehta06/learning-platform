import { z } from "zod";
import { STRONG_MODEL_ID } from "../client";
import { runText } from "../run";
import { assertNoSpoiler } from "../spoiler";
import type { HintLevel } from "../../fsm";

export const hintSchema = z.object({
  hint: z.string(),
  /** Level the hint actually targets (never above what was requested). */
  level: z.number().min(1).max(4),
});
export type HintResult = z.infer<typeof hintSchema>;

interface HintInput {
  level: HintLevel;
  problemTitle: string;
  problemSummary: string;
  /** Learner's logged reasoning so far (deconstruct + think). */
  learnerReasoning: string;
  /** Current code draft, if any. */
  draftCode?: string;
  /** Server-only reference material — NEVER sent for L1–L2. */
  reference?: {
    pattern?: string;
    stateTransition?: string;
    snippet?: string;
  };
}

const LEVEL_INSTRUCTIONS: Record<Exclude<HintLevel, 0>, string> = {
  1: `L1 — Observation only. Point out something visible in the problem statement
or the learner's own words that they seem to have overlooked. Do NOT name patterns,
data structures, or any part of the solution approach.`,
  2: `L2 — Pattern / data structure cue. You may NAME the pattern or data structure
to consider (use the provided reference pattern label) but must NOT describe how to
apply it, transition state, or show any code.`,
  3: `L3 — State transition. Describe the state transition or key step in words
or high-level pseudocode only (use the provided reference). Never show runnable code
or the full approach.`,
  4: `L4 — Minimal snippet. You may show ONLY the provided minimal reference snippet
(a few critical lines), with a one-line explanation. Never show the full solution.`,
};

/**
 * Level-isolated hint builder — the ONLY place reference solution material
 * is combined with a prompt, and only for levels allowed by the ladder.
 */
export async function buildHint(input: HintInput): Promise<HintResult> {
  if (input.level === 0) {
    throw new Error("Hint level 0 means no hint");
  }

  const parts = [
    `You are the Progressive Hint Ladder agent (level ${input.level}) of a Socratic coding coach.`,
    LEVEL_INSTRUCTIONS[input.level],
    `Anti-spoiler rules: one focused hint, never the full solution, never corrected code.`,
    ``,
    `Problem: ${input.problemTitle}`,
    `Summary: ${input.problemSummary}`,
    ``,
    `Learner's reasoning so far:`,
    `"""${input.learnerReasoning}"""`,
  ];
  if (input.draftCode) {
    parts.push(``, `Learner's current draft:`, "```python", input.draftCode, "```");
  }

  if (input.level >= 2 && input.reference?.pattern) {
    parts.push(``, `Reference pattern label (L2+): ${input.reference.pattern}`);
  }
  if (input.level >= 3 && input.reference?.stateTransition) {
    parts.push(``, `Reference state transition (L3+ only):`, input.reference.stateTransition);
  }
  if (input.level >= 4 && input.reference?.snippet) {
    parts.push(``, `Reference minimal snippet (L4 only):`, "```python", input.reference.snippet, "```");
  }

  const instructions = parts.join("\n");
  const text = await runText({
    instructions,
    prompt: `Give the level-${input.level} hint now. One hint only.`,
    modelId: STRONG_MODEL_ID,
  });

  // Hard anti-spoiler check against reference code (L1–L2 must never leak).
  if (input.reference?.snippet && input.level < 4) {
    assertNoSpoiler(text, input.reference.snippet);
  }

  return { hint: text, level: input.level };
}
