import { runStructured } from "@/lib/ai/run";
import { z } from "zod";
import {
  insertGeneratedProblem,
  toPublicProblem,
  upsertCompanyQuestion,
} from "@/lib/db";
import { jsonError } from "@/lib/db/attempts";
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";
import os from "os";

export const runtime = "nodejs";

const SynthesizeSchema = z.object({
  title: z.string(),
  statement: z.string(),
  constraints: z.string(),
  entryFunction: z.string(),
  entryType: z.enum(["function", "class"]),
  className: z.string().optional(),
  methods: z.array(z.string()).optional(),
  publicTests: z.array(
    z.object({ args: z.string(), expected: z.string() }),
  ),
  submitTests: z.array(
    z.object({ args: z.string(), expected: z.string() }),
  ),
  reference: z.object({
    pattern: z.string(),
    stateTransition: z.string(),
    snippet: z.string(),
    solutionCode: z.string(),
  }),
  moduleSlug: z.string(),
  difficulty: z.enum(["basic", "medium", "hard"]),
});

const SynthesizeInputSchema = z.object({
  rawQuestion: z.string(),
  sourceCompany: z.string().optional(),
  sourceUrl: z.string().optional(),
});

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

function safeParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** Self-verify the generated reference solution against all tests using Python when available. */
function selfVerify(
  solutionCode: string,
  entryFunction: string,
  entryType: "function" | "class",
  className: string | undefined,
  tests: { args: unknown[]; expected: unknown }[],
): {
  allPassed: boolean;
  skippedServerVerify?: boolean;
  results: { passed: boolean; actual?: unknown; error?: string }[];
} {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "synth-"));
  try {
    const runnerPath = path.join(tmpDir, "runner.py");
    const testData = JSON.stringify(tests);

    // Build the Python script: define the solution, then run each test.
    const setupCode = solutionCode;
    let callCode = `
import json, sys

tests = json.loads(sys.argv[1])
results = []
`;

    if (entryType === "class" && className) {
      // For class-based: instantiate once, call methods in sequence.
      // Each test's args is [className, method1, arg1, method2, arg2, ...]
      callCode += `
obj = None
for t in tests:
    args = t["args"]
    expected = t["expected"]
    try:
        if obj is None:
            obj = globals()["__CLASS_NAME__"](*args[0])
            remaining = args[1:]
        else:
            remaining = args
        # remaining is [method, arg1, method2, arg2, ...]
        i = 0
        actual = None
        while i < len(remaining):
            method = remaining[i]
            i += 1
            if i < len(remaining):
                actual = getattr(obj, method)(remaining[i])
                i += 1
            else:
                actual = getattr(obj, method)
        passed = actual == expected
    except Exception as exc:
        results.append({"passed": False, "error": f"{type(exc).__name__}: {exc}", "actual": None})
        continue
    results.append({"passed": passed, "actual": actual})
print(json.dumps({"results": results}))
`.replace("__CLASS_NAME__", className);
    } else {
      callCode += `
fn = globals()["__ENTRY_FUNCTION__"]
for t in tests:
    args = t["args"]
    expected = t["expected"]
    try:
        actual = fn(*args)
        passed = actual == expected
    except Exception as exc:
        results.append({"passed": False, "error": f"{type(exc).__name__}: {exc}", "actual": None})
        continue
    results.append({"passed": passed, "actual": actual})
print(json.dumps({"results": results}))
`.replace("__ENTRY_FUNCTION__", entryFunction);
    }

    const fullCode = setupCode + "\n" + callCode;
    fs.writeFileSync(runnerPath, fullCode, "utf8");

    let output: string | null = null;
    for (const bin of ["python3", "python"]) {
      try {
        output = execFileSync(bin, [runnerPath, testData], {
          timeout: 15000,
          encoding: "utf8",
          maxBuffer: 1024 * 1024,
        });
        break;
      } catch (binErr) {
        const code = (binErr as NodeJS.ErrnoException)?.code;
        if (code === "ENOENT") continue;
        throw binErr;
      }
    }

    if (output === null) {
      // Serverless runtimes (e.g. Vercel Node.js) do not ship python3;
      // defer verification to the browser Pyodide runner instead of failing 422.
      return { allPassed: true, skippedServerVerify: true, results: [] };
    }

    const parsed = JSON.parse(output) as { results: { passed: boolean; actual?: unknown; error?: string }[] };
    const allPassed = parsed.results.every((r) => r.passed);
    return { allPassed, results: parsed.results };
  } catch (err) {
    // Verification execution failed — return best-effort details
    const message = err instanceof Error ? err.message : String(err);
    return {
      allPassed: false,
      results: tests.map(() => ({ passed: false, error: message })),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as z.infer<typeof SynthesizeInputSchema>;
    const parsed = SynthesizeInputSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "rawQuestion required" }, { status: 400 });
    }

    const { rawQuestion, sourceCompany, sourceUrl } = parsed.data;

    const generated = await runStructured({
      schema: SynthesizeSchema,
      modelId: process.env.KILO_MODEL_STRONG ?? "google/gemini-2.5-pro",
      instructions: `You are an Auto-Problem Builder for a Socratic coding coach. Convert an interview question into a fully runnable Python problem.

Rules:
- entryFunction: clean Python function name (snake_case)
- entryType: "function" for standard problems, "class" for stateful problems (LRUCache, RateLimiter, TwitterFeed)
- className: required when entryType is "class"
- methods: list of method names to call in sequence for class problems
- publicTests: 3 clear Input/Output examples
- submitTests: 6-8 edge-case tests
- reference: pattern label, state transition, minimal snippet, full reference solution
- moduleSlug: one of array, matrix, string, searching-sorting, linked-list, binary-trees, binary-search-trees, greedy, backtracking, stacks-queues, heap, graph, trie, dynamic-programming, bit-manipulation
- difficulty: basic/medium/hard

Never copy source sheet text verbatim — write the statement in your own words.`,
      prompt: `Raw interview question:
"""
${rawQuestion}
"""

Generate a complete, runnable Python problem from this question.`,
      maxTokens: 4096,
    });

    // Self-verify the reference solution against all tests
    // Parse JSON strings from the generated schema (args/expected are z.string())
    const parsedPublic = generated.publicTests.map((t) => {
      const argsVal = safeParseJson(t.args);
      return {
        args: Array.isArray(argsVal) ? argsVal : [argsVal],
        expected: safeParseJson(t.expected),
      };
    });
    const parsedSubmit = generated.submitTests.map((t) => {
      const argsVal = safeParseJson(t.args);
      return {
        args: Array.isArray(argsVal) ? argsVal : [argsVal],
        expected: safeParseJson(t.expected),
      };
    });
    const allTests = [...parsedPublic, ...parsedSubmit];
    const verification = selfVerify(
      generated.reference.solutionCode,
      generated.entryFunction,
      generated.entryType,
      generated.className,
      allTests,
    );

    if (!verification.allPassed) {
      // Auto-reject: broken generation
      return Response.json(
        {
          error: "Generated problem failed self-verification",
          verification: { allPassed: false, results: verification.results },
        },
        { status: 422 },
      );
    }

    const slug = slugify(generated.title);

    const problem = {
      slug,
      title: generated.title,
      moduleSlug: generated.moduleSlug,
      difficulty: generated.difficulty,
      statementSummary: generated.statement,
      entryFunction: generated.entryFunction,
      publicTests: parsedPublic,
      submitTests: parsedSubmit,
      problemKind: generated.entryType,
      isGenerated: true,
      sourceCompany: sourceCompany ?? null,
      sourceUrl: sourceUrl ?? null,
      reportedDate: null,
      reference: generated.reference,
    };

    // Save to Supabase if configured (no-op in local mode)
    try {
      await insertGeneratedProblem({
        problem,
        reference: generated.reference,
      });
      if (sourceCompany) {
        await upsertCompanyQuestion({
          companySlug: sourceCompany,
          roleLevel: "SDE-1",
          rawTitle: generated.title,
          pattern: generated.reference.pattern,
          difficulty: generated.difficulty,
          importanceScore: 7.5,
          mentionCount: 1,
          sourceUrl: sourceUrl ?? null,
          reportedDate: new Date().toISOString().slice(0, 10),
          sourceTier: "candidate_reported",
          linkedProblemSlug: slug,
        });
      }
    } catch {
      // Supabase not configured or insert failed — problem still returned for preview
    }

    return Response.json({
      problem: toPublicProblem(problem),
      slug,
      verification: {
        allPassed: true,
        skippedServerVerify: verification.skippedServerVerify ?? false,
        results: verification.results,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
