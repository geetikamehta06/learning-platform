/**
 * Anti-spoiler guard: strips any hint/review output that leaks reference
 * solution lines. Enforced server-side before the response reaches the
 * browser; also asserted by promptfoo `fix-the-code` evals.
 */

function normalize(line: string): string {
  return line
    .replace(/\s+/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

export function extractSolutionLines(solutionCode: string): string[] {
  return solutionCode
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length >= 12 && !l.startsWith("#") && !l.startsWith("//"));
}

/** Returns the leaked lines found in `output` (empty = safe). */
export function findSpoilers(output: string, solutionCode: string): string[] {
  const out = normalize(output);
  return extractSolutionLines(solutionCode).filter((line) => {
    const n = normalize(line);
    return n.length >= 12 && out.includes(n);
  });
}

/** Throws if output leaks reference solution lines. */
export function assertNoSpoiler(output: string, solutionCode: string): void {
  const leaks = findSpoilers(output, solutionCode);
  if (leaks.length > 0) {
    throw new Error(
      `Anti-spoiler violation: output contains ${leaks.length} reference solution line(s)`,
    );
  }
}
