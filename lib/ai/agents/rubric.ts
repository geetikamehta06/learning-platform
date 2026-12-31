import { z } from "zod";
import { FAST_MODEL_ID } from "../client";
import { runStructured } from "../run";

export const rubricSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  /** One focused question when not passed (anti-spoiler: never answers). */
  nextQuestion: z.string(),
  missing: z.array(z.string()).max(6),
  strengths: z.array(z.string()).max(6),
});
export type RubricResult = z.infer<typeof rubricSchema>;

const instructions = `You are Gate 1 (Deconstruct) rubric grader for a Socratic coding coach.
The learner must state: constraints, input/output shape, and edge cases BEFORE coding.

Grade only what they wrote against the rubric:
- constraints identified (time/space expectations if stated)
- input/output signature clear
- at least the obvious edge cases (empty, single element, duplicates, negatives — as relevant)
- scale awareness: for product-company problems, N can reach 10^5 — did they flag O(n^2) or worse as a TLE risk?

Rules (anti-spoiler):
- Ask exactly ONE focused follow-up question when they fail.
- Never state the solution, algorithm name for the answer, or key insight they missed — only ask them to produce it themselves.
- Never write code.`;

export function gradeDeconstruct(args: {
  problemTitle: string;
  problemSummary: string;
  learnerResponse: string;
}): Promise<RubricResult> {
  return runStructured({
    schema: rubricSchema,
    instructions,
    modelId: FAST_MODEL_ID,
    prompt: `Problem: ${args.problemTitle}
Summary: ${args.problemSummary}

Learner's deconstruction:
"""
${args.learnerResponse}
"""`,
  });
}
