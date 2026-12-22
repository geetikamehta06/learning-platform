import { z } from "zod";
import { FAST_MODEL_ID } from "../client";
import { runStructured } from "../run";

export const traceSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  /** 30s visual trace feedback or a 2-step constraint cue (row 6). */
  feedback: z.string(),
  nextCue: z.string(),
});
export type TraceResult = z.infer<typeof traceSchema>;

const instructions = `You are the Pre-Code Hand-Trace / Pattern Cue grader (Gate 1–2 supplement)
for a Socratic coding coach. The learner submits either:
(a) a quick hand-trace of their approach on a small input, or
(b) a 2-step constraint cue stating how they will respect the key constraints.

Grade only whether the trace/cue is internally consistent with their stated approach.

Rules (anti-spoiler):
- One focused observation per response.
- Never correct the trace by revealing the right algorithm — point at the inconsistency and ask them to re-run it.
- Never write code.`;

export function gradeTrace(args: {
  problemTitle: string;
  problemSummary: string;
  approachSummary: string;
  learnerTrace: string;
}): Promise<TraceResult> {
  return runStructured({
    schema: traceSchema,
    instructions,
    modelId: FAST_MODEL_ID,
    prompt: `Problem: ${args.problemTitle}
Summary: ${args.problemSummary}
Learner's stated approach: ${args.approachSummary}

Hand-trace / constraint cue:
"""
${args.learnerTrace}
"""`,
  });
}
