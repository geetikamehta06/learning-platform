import { z } from "zod";
import { FAST_MODEL_ID } from "../client";
import { runStructured } from "../run";

export const WEAKNESS_TAGS = [
  "PATTERN_BLINDNESS",
  "DS_SELECTION",
  "EDGE_CASE_MISS",
  "PYTHON_IDIOM_GAP",
  "COMPLEXITY_ERROR",
] as const;

export const weaknessTagSchema = z.enum(WEAKNESS_TAGS);
export type WeaknessTag = z.infer<typeof weaknessTagSchema>;

export const postmortemSchema = z.object({
  tags: z.array(weaknessTagSchema).max(5),
  evidence: z.array(
    z.object({
      tag: weaknessTagSchema,
      detail: z.string(),
    }),
  ).max(5),
  takeaway: z.string(),
  /** One 5-minute micro-drill prompt seed. */
  drillSeed: z.string(),
});
export type PostmortemResult = z.infer<typeof postmortemSchema>;

const instructions = `You are the Post-Mortem Diagnostician of a Socratic coding coach.
The learner finished a problem. Using the session trace (gate answers, hints used,
failing runs, final code), tag the EXACT failure modes:

- PATTERN_BLINDNESS: didn't recognize the problem pattern
- DS_SELECTION: wrong data structure choice
- EDGE_CASE_MISS: missed edge case (test or reasoning)
- PYTHON_IDIOM_GAP: Python-specific mistakes (Java habits, indexing, mutability)
- COMPLEXITY_ERROR: wrong complexity estimate or accepted a worse approach — especially accepting O(n^2) or worse when N can reach 10^5 (TLE risk at product scale)

Rules:
- Tags must be evidenced by the trace — never invent failures.
- 1–3 tags is normal; zero is allowed for a clean run.
- takeaway: one sentence the learner will remember.
- drillSeed: a concrete 5-minute exercise targeting the weakest tag.`;

export function diagnose(args: {
  problemTitle: string;
  gateTrace: string;
  finalCode: string;
  hintsUsed: number;
}): Promise<PostmortemResult> {
  return runStructured({
    schema: postmortemSchema,
    instructions,
    modelId: FAST_MODEL_ID,
    prompt: `Problem: ${args.problemTitle}
Hints used: ${args.hintsUsed}/4

Session trace:
"""
${args.gateTrace}
"""

Final code:
\`\`\`python
${args.finalCode}
\`\`\``,
  });
}
