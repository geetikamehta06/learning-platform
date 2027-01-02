import type { CurriculumModule, Problem } from "./types";
import { SHEET_TOPICS } from "./question-bank";

/**
 * Curriculum is generated from Love Babbar's 450 DSA sheet
 * (lib/db/question-bank.ts) plus 4 guided exemplar problems that carry
 * automated tests, reference solutions, and speedrun skeletons.
 *
 * Sheet problems are self-assessed (no fixtures): the full gate flow still
 * applies, and Gate 4 offers "Mark as solved" instead of Run/Submit tests.
 */

function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

function entryFunctionFor(input: string): string {
  let base = input
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!base) base = "solve";
  if (/^[0-9]/.test(base)) base = `q_${base}`;
  return base.slice(0, 48).replace(/_+$/, "");
}

function difficultyFor(tier: "basic" | "core" | "pro"): Problem["difficulty"] {
  if (tier === "basic") return "basic";
  if (tier === "core") return "medium";
  return "hard";
}

export const SEED_MODULES: CurriculumModule[] = SHEET_TOPICS.map((t) => ({
  slug: t.slug,
  tier: t.tier,
  displayOrder: t.displayOrder,
  title: t.title,
}));

/** Fully-wired exemplars: automated tests + reference + speedrun skeleton. */
const GUIDED_PROBLEMS: Problem[] = [
  {
    slug: "reverse-an-array",
    title: "Reverse an Array",
    moduleSlug: "array",
    difficulty: "basic",
    statementSummary:
      "Write a function that returns a new array (written as a Python list, e.g. [1, 2, 3, 4]) in reverse order. Keep the original array unchanged (do not modify it in place). Empty [] and single-element [7] inputs are valid.",
    entryFunction: "reverse_list",
    publicTests: [
      { args: [[1, 2, 3, 4]], expected: [4, 3, 2, 1] },
      { args: [[]], expected: [] },
      { args: [[7]], expected: [7] },
    ],
    submitTests: [
      { args: [[1, 2, 3, 4, 5]], expected: [5, 4, 3, 2, 1] },
      { args: [["a", "b"]], expected: ["b", "a"] },
      { args: [[-1, 0, 1]], expected: [1, 0, -1] },
      { args: [[]], expected: [] },
    ],
    speedrunSkeleton: {
      blanks: [
        "result = []",
        "for i in range(len(nums) - 1, -1, -1):",
        "result.append(nums[i])",
        "return result",
      ],
      critical: [1, 3],
    },
    reference: {
      pattern: "index-traversal-reverse",
      stateTransition:
        "Walk indices from the last position down to 0, appending each element to a fresh list, then return it.",
      snippet: "for i in range(len(nums) - 1, -1, -1):\n    result.append(nums[i])",
      solutionCode:
        "def reverse_list(nums):\n    result = []\n    for i in range(len(nums) - 1, -1, -1):\n        result.append(nums[i])\n    return result",
    },
  },
  {
    slug: "second-largest",
    title: "Second Largest Distinct Value",
    moduleSlug: "array",
    difficulty: "basic",
    statementSummary:
      "Given an array of integers (a Python list), return the second largest distinct value. If fewer than two distinct values exist, return None. Duplicates of the largest value do not count.",
    entryFunction: "second_largest",
    publicTests: [
      { args: [[3, 1, 4, 4, 2]], expected: 3 },
      { args: [[5, 5, 5]], expected: null },
      { args: [[1]], expected: null },
    ],
    submitTests: [
      { args: [[7, 7, 6]], expected: 6 },
      { args: [[-1, -2, -3]], expected: -2 },
      { args: [[1, 2, 3, 4]], expected: 3 },
      { args: [[10, 10]], expected: null },
    ],
    reference: {
      pattern: "single-pass-two-track",
      stateTransition:
        "Track the largest and second-largest distinct values in one pass; update both when a new maximum appears, and only the second slot when a value sits strictly between the two.",
      snippet:
        "if x > largest:\n    second, largest = largest, x\nelif x != largest and x > second:\n    second = x",
      solutionCode:
        "def second_largest(nums):\n    largest = second = None\n    for x in nums:\n        if largest is None or x > largest:\n            second, largest = largest, x\n        elif x != largest and (second is None or x > second):\n            second = x\n    return second",
    },
  },
  {
    slug: "check-palindrome",
    title: "Check Palindrome String",
    moduleSlug: "string",
    difficulty: "basic",
    statementSummary:
      "Return True if the given string reads the same forwards and backwards, ignoring letter case. The empty string is a palindrome.",
    entryFunction: "is_palindrome",
    publicTests: [
      { args: ["racecar"], expected: true },
      { args: ["RaceCar"], expected: true },
      { args: ["hello"], expected: false },
    ],
    submitTests: [
      { args: [""], expected: true },
      { args: ["Abba"], expected: true },
      { args: ["abcba"], expected: true },
      { args: ["ab"], expected: false },
    ],
    reference: {
      pattern: "two-pointers-converge",
      stateTransition:
        "Compare characters from both ends moving inward with case-normalized lookup; a mismatch at any step means not a palindrome.",
      snippet: "s = s.lower()\nleft, right = 0, len(s) - 1",
      solutionCode:
        "def is_palindrome(s):\n    s = s.lower()\n    left, right = 0, len(s) - 1\n    while left < right:\n        if s[left] != s[right]:\n            return False\n        left += 1\n        right -= 1\n    return True",
    },
  },
  {
    slug: "pair-sum",
    title: "Pair Summing to Target",
    moduleSlug: "array",
    difficulty: "medium",
    statementSummary:
      "Given a list of integers and a target, return the 0-based indices of two distinct elements that add up to the target. Exactly one solution exists; you may return the pair in any order. The same element cannot be used twice.",
    entryFunction: "pair_sum",
    publicTests: [
      { args: [[2, 7, 11, 15], 9], expected: [0, 1] },
      { args: [[3, 2, 4], 6], expected: [1, 2] },
    ],
    submitTests: [
      { args: [[1, 5, 9, 13], 14], expected: [1, 2] },
      { args: [[-3, 4, 3, 90], 0], expected: [0, 2] },
      { args: [[0, 4, 3, 0], 0], expected: [0, 3] },
      { args: [[5, 75, 25], 100], expected: [1, 2] },
    ],
    reference: {
      pattern: "hash-map-lookup",
      stateTransition:
        "For each value x, check whether (target - x) has already been seen; store each value's index as you go so the complement resolves in one pass.",
      snippet: "need = target - x\nif need in seen:\n    return [seen[need], i]",
      solutionCode:
        "def pair_sum(nums, target):\n    seen = {}\n    for i, x in enumerate(nums):\n        need = target - x\n        if need in seen:\n            return [seen[need], i]\n        seen[x] = i\n    return []",
    },
  },
];

function buildSheetProblems(): Problem[] {
  const usedSlugs = new Set(GUIDED_PROBLEMS.map((p) => p.slug));
  const seenTitles = new Set<string>();
  const out: Problem[] = [];

  for (const topic of SHEET_TOPICS) {
    for (const rawTitle of topic.questions) {
      const title = rawTitle.trim();
      const dedupeKey = `${topic.slug}:${title.toLowerCase()}`;
      if (seenTitles.has(dedupeKey)) continue;
      seenTitles.add(dedupeKey);

      const base = slugify(title);
      if (!base) continue;
      let slug = base;
      for (let n = 2; usedSlugs.has(slug); n++) slug = `${base}-${n}`;
      usedSlugs.add(slug);

      const entryFunction = entryFunctionFor(title);
      out.push({
        slug,
        title,
        moduleSlug: topic.slug,
        difficulty: difficultyFor(topic.tier),
        statementSummary:
          `Write a Python function \`${entryFunction}\` that solves: ${title}. ` +
          `Work out the inputs, outputs, constraints, and edge cases first — ` +
          `the editor unlocks after you deconstruct the problem and reason about your approach.`,
        entryFunction,
        publicTests: [],
        submitTests: [],
      });
    }
  }
  return out;
}

export const SEED_PROBLEMS: Problem[] = [...GUIDED_PROBLEMS, ...buildSheetProblems()];
