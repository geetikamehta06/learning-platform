import type { CurriculumModule, Problem } from "./types";

/**
 * M1 seed — Striver's A2Z DSA Sheet reference (IDs + links only; statements
 * in our own wording). Full Basic 86 + ~50 Core/Pro import runs via the
 * re-runnable seed script; these exemplars wire the pipeline end-to-end.
 *
 * Verify actual Basic tier count at seed time (sheet shows 86 but
 * Beginner 83 + Sorting 7 = 90).
 */

export const SEED_MODULES: CurriculumModule[] = [
  { slug: "beginner", tier: "basic", displayOrder: 1, title: "Beginner Problems" },
  { slug: "sorting", tier: "basic", displayOrder: 2, title: "Sorting" },
  { slug: "arrays", tier: "core", displayOrder: 3, title: "Arrays" },
  { slug: "binary-search", tier: "core", displayOrder: 4, title: "Binary Search" },
];

export const SEED_PROBLEMS: Problem[] = [
  {
    slug: "reverse-an-array",
    title: "Reverse an Array",
    moduleSlug: "beginner",
    difficulty: "basic",
    statementSummary:
      "Write a function that returns a new list containing the elements of the input list in reverse order. The input list must not be modified in place. Empty and single-element lists are valid inputs.",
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
    moduleSlug: "beginner",
    difficulty: "basic",
    statementSummary:
      "Given a list of integers, return the second largest DISTINCT value. If fewer than two distinct values exist, return None. Duplicates of the largest value do not count as a candidate.",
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
    moduleSlug: "beginner",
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
    moduleSlug: "arrays",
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
