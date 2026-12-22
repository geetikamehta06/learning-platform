import { z } from "zod";
import { STRONG_MODEL_ID } from "../client";
import { runStructured } from "../run";

export const defendSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  /** 2–3 rubric-scored follow-ups asked one at a time by the caller. */
  question: z.string(),
  rubricPoint: z.string(),
  answerQuality: z.string().nullable(),
  allPassed: z.boolean(),
});
export type DefendResult = z.infer<typeof defendSchema>;

const instructions = `You are the Gate 4.5 Defend-your-solution scorer for a Socratic coding coach.
After tests pass, the learner must DEFEND the solution: complexity, edge cases, trade-offs.

Two modes (set in prompt):
- ASK: produce the next follow-up question (one at a time; 2–3 total).
- SCORE: score the learner's answer against the rubric point.

Rules (anti-spoiler):
- Ask one focused question per turn.
- Never answer the question yourself or supply the correct complexity — grade theirs.
- Questions must be answerable from THEIR code, not from hidden knowledge.`;

export function defendRound(args: {
  mode: "ASK" | "SCORE";
  problemTitle: string;
  code: string;
  questionIndex: number;
  rubricPoint?: string;
  learnerAnswer?: string;
}): Promise<DefendResult> {
  const askBlock =
    args.mode === "ASK"
      ? `Produce follow-up #${args.questionIndex + 1} of 2–3. Pick from: complexity justification, an edge case and how their code handles it, or a trade-off of their approach.`
      : `Score the learner's answer against this rubric point: ${args.rubricPoint}
Learner's answer: """${args.learnerAnswer}"""`;

  return runStructured({
    schema: defendSchema,
    instructions,
    modelId: STRONG_MODEL_ID,
    prompt: `Problem: ${args.problemTitle}

Learner's passing code:
\`\`\`python
${args.code}
\`\`\`

Mode: ${args.mode}
${askBlock}`,
  });
}
