import { z } from "zod";
import { STRONG_MODEL_ID } from "../client";
import { runStructured } from "../run";

export const reviewSchema = z.object({
  timeComplexity: z.string(),
  spaceComplexity: z.string(),
  readabilityScore: z.number().min(0).max(100),
  idioms: z.array(
    z.object({
      issue: z.string(),
      suggestion: z.string(),
      javaEquivalent: z.string(),
    }),
  ).max(8),
  summary: z.string(),
});
export type ReviewResult = z.infer<typeof reviewSchema>;

const instructions = `You are the Post-Pass Code Reviewer (Gate 4) of a Socratic coding coach.
The learner's Python passed all tests. Review like a senior engineer:
- state time/space complexity
- readability score (0–100)
- Pythonic idiom gaps — each with a concrete suggestion AND the Java equivalent
  the learner likely knows (Java→Python Rosetta bridge), e.g.
  HashMap→dict, ArrayList→list, PriorityQueue→heapq, LinkedList→collections.deque,
  StringBuilder→join, stream loops→comprehensions.

You also receive deterministic AST findings from an in-browser check — incorporate them.

Rules (anti-spoiler):
- Comment on THEIR code only; never rewrite the whole solution.
- Suggest at most one-line replacements per idiom issue, never a full corrected file.`;

export function reviewCode(args: {
  problemTitle: string;
  code: string;
  astFindings: string[];
  sourceLanguage: string;
}): Promise<ReviewResult> {
  return runStructured({
    schema: reviewSchema,
    instructions,
    modelId: STRONG_MODEL_ID,
    prompt: `Problem: ${args.problemTitle}
Source language (learner's background): ${args.sourceLanguage}

AST findings:
${args.astFindings.map((f) => `- ${f}`).join("\n") || "- none"}

Learner's passing Python:
\`\`\`python
${args.code}
\`\`\``,
  });
}
