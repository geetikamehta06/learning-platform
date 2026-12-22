import { generateText, Output, type LanguageModel } from "ai";
import { ZodError, type ZodType } from "zod";
import { kilo, modelChain } from "./client";

interface StructuredRun<T> {
  schema: ZodType<T>;
  instructions: string;
  prompt: string;
  /** Primary model id; fallbacks run automatically on failure. */
  modelId: string;
  maxTokens?: number;
}

/**
 * Runs a structured generation through the Kilo fallback chain.
 * AI SDK v7 conventions: `instructions` (not `system`) + `Output.object`
 * via generateText (not generateObject).
 */
export async function runStructured<T>(args: StructuredRun<T>): Promise<T> {
  const chain = modelChain(args.modelId);
  let lastError: unknown;

  for (const id of chain) {
    try {
      const model: LanguageModel = kilo(id);
      const { output } = await generateText({
        model,
        instructions: args.instructions,
        prompt: args.prompt,
        output: Output.object({ schema: args.schema }),
        // Free Kilo models are reasoning-heavy (~850 reasoning tokens typical).
        maxOutputTokens: args.maxTokens ?? 4096,
      });
      if (output == null) throw new Error("Empty structured output");
      return output;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All models in fallback chain failed");
}

/** Plain-text generation through the same fallback chain. */
export async function runText(args: {
  instructions: string;
  prompt: string;
  modelId: string;
  maxTokens?: number;
}): Promise<string> {
  const chain = modelChain(args.modelId);
  let lastError: unknown;

  for (const id of chain) {
    try {
      const { text } = await generateText({
        model: kilo(id),
        instructions: args.instructions,
        prompt: args.prompt,
        maxOutputTokens: args.maxTokens ?? 3072,
      });
      if (!text.trim()) throw new Error("Empty text output");
      return text;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("All models in fallback chain failed");
}

export function isZodError(err: unknown): err is ZodError {
  return err instanceof ZodError;
}
