import { z } from "zod";
import { FAST_MODEL_ID } from "../client";
import { runStructured } from "../run";
import type { WeaknessTag } from "./postmortem";

export const microDrillSchema = z.object({
  title: z.string(),
  prompt: z.string(),
  /** Starter stub the learner edits (never contains the answer). */
  stubCode: z.string(),
  expectedConcept: z.string(),
  minutes: z.number().min(1).max(10),
});
export type MicroDrill = z.infer<typeof microDrillSchema>;

const instructions = `You are the Micro-Drill Generator of a Socratic coding coach.
Generate ONE 5-minute targeted drill for the given weakness tag.

Rules (anti-spoiler):
- The drill must require the learner to PRODUCE the missing skill, not recognize it.
- stubCode: a short incomplete snippet with a clearly marked hole (# TODO) — never the answer.
- Keep it under 10 lines. One focused concept.`;

const TAG_PROMPTS: Record<WeaknessTag, string> = {
  PATTERN_BLINDNESS:
    "Drill: show 2–3 tiny problem vignettes and have the learner label which pattern each belongs to (naming only, no implementation).",
  DS_SELECTION:
    "Drill: given an operation profile (e.g. frequent min-extract + insert), have the learner choose the data structure and justify in one line.",
  EDGE_CASE_MISS:
    "Drill: give a function that passes main cases; learner must list and handle the 3 edge cases for the input domain.",
  PYTHON_IDIOM_GAP:
    "Drill: rewrite one Java-idiomatic line into idiomatic Python (e.g. HashMap→dict, index loop→enumerate/zip).",
  COMPLEXITY_ERROR:
    "Drill: given two snippets, learner states Big-O of each and which to keep under a stated constraint.",
};

export function generateDrill(args: {
  tag: WeaknessTag;
  problemTitle: string;
  seed?: string;
}): Promise<MicroDrill> {
  return runStructured({
    schema: microDrillSchema,
    instructions,
    modelId: FAST_MODEL_ID,
    prompt: `Weakness tag: ${args.tag}
${TAG_PROMPTS[args.tag]}
Source problem: ${args.problemTitle}
${args.seed ? `Diagnostician's seed: ${args.seed}` : ""}`,
  });
}
