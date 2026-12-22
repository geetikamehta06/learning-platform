import { z } from "zod";
import { FAST_MODEL_ID } from "../client";
import { runStructured } from "../run";

export const thinkSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  nextQuestion: z.string(),
  bruteForceStated: z.boolean(),
  improvementDirectionClear: z.boolean(),
  notes: z.string(),
});
export type ThinkResult = z.infer<typeof thinkSchema>;

const instructions = `You are Gate 2 (Think Before Coding) grader for a Socratic coding coach.
The learner must explain: (1) a brute-force approach, (2) its complexity, (3) the intuition
toward a better approach — before the code editor unlocks.

Grade clarity of reasoning, not correctness of the final algorithm.

Rules (anti-spoiler):
- Ask exactly ONE focused follow-up question when they fail.
- Do not reveal the optimal pattern, data structure, or trick — even if they are close.
- Never write code or pseudocode of the solution.`;

export function gradeThink(args: {
  problemTitle: string;
  problemSummary: string;
  learnerResponse: string;
}): Promise<ThinkResult> {
  return runStructured({
    schema: thinkSchema,
    instructions,
    modelId: FAST_MODEL_ID,
    prompt: `Problem: ${args.problemTitle}
Summary: ${args.problemSummary}

Learner's think-before-coding writeup:
"""
${args.learnerResponse}
"""`,
  });
}
