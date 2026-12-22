import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { assertNoSpoiler, findSpoilers } from "../lib/ai/spoiler";
import { AST_CHECK_SRC } from "../lib/exec/ast-check.src";

const SOLUTION = `def pair_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        need = target - x
        if need in seen:
            return [seen[need], i]
        seen[x] = i
    return []`;

describe("anti-spoiler guard", () => {
  it("flags outputs containing reference solution lines", () => {
    const leak = "Just do: if need in seen: return [seen[need], i]";
    expect(findSpoilers(leak, SOLUTION).length).toBeGreaterThan(0);
    expect(() => assertNoSpoiler(leak, SOLUTION)).toThrow(/Anti-spoiler/);
  });

  it("allows safe hints", () => {
    const safe =
      "Look again at what the problem statement says about duplicate elements — what does that imply for your lookup?";
    expect(findSpoilers(safe, SOLUTION)).toEqual([]);
    expect(() => assertNoSpoiler(safe, SOLUTION)).not.toThrow();
  });

  it("tolerates whitespace differences in leaked code", () => {
    const leak = "if   need  in   seen :\n    return [ seen[need] , i ]";
    expect(findSpoilers(leak, SOLUTION).length).toBeGreaterThan(0);
  });
});

describe("AST check source sync", () => {
  it("in-worker AST_CHECK_SRC matches lib/exec/ast-check.py", () => {
    const pyPath = path.join(__dirname, "..", "lib", "exec", "ast-check.py");
    const pyFile = readFileSync(pyPath, "utf8");
    // The TS constant is the python source wrapped for pyodide.runPython.
    expect(AST_CHECK_SRC.trim()).toBe(pyFile.trim());
  });
});
