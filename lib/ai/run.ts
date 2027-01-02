import { generateText, Output, type LanguageModel } from "ai";
import { ZodError, type ZodType } from "zod";
import { kilo, kiloAnonymous, modelChain } from "./client";

interface StructuredRun<T> {
  schema: ZodType<T>;
  instructions: string;
  prompt: string;
  /** Primary model id; fallbacks run automatically on failure. */
  modelId: string;
  maxTokens?: number;
}

/** Gateway rejected the credential — stop using the keyed client. */
function isAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /INVALID_TOKEN|authentication_required|authentication token is invalid|invalid api key|unauthorized|\b401\b/i.test(
    msg,
  );
}

/**
 * Try every (client × model) combination: keyed chain first, then the
 * anonymous free tier — so an expired KILO_API_KEY degrades instead of
 * breaking every gate.
 */
async function withFallback<T>(
  modelId: string,
  fn: (model: LanguageModel) => Promise<T>,
): Promise<T> {
  const chain = modelChain(modelId);
  let lastError: unknown;

  for (const client of [kilo, kiloAnonymous]) {
    for (const id of chain) {
      try {
        return await fn(client(id));
      } catch (err) {
        lastError = err;
        // Dead key: skip the rest of the keyed chain, go anonymous immediately.
        if (client === kilo && isAuthError(err)) break;
      }
    }
  }

  const rawMsg =
    lastError instanceof Error ? lastError.message : String(lastError ?? "");
  if (/AI_APICallError|429|rate.?limit|quota|timeout|fetch failed|All models/i.test(rawMsg)) {
    throw new Error(
      "The AI Coach is temporarily busy (free-tier rate limit). Please wait 10–15 seconds and try again.",
    );
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("The AI Coach could not respond right now. Please try again.");
}

/**
 * Runs a structured generation through the Kilo fallback chain.
 * AI SDK v7 conventions: `instructions` (not `system`) + `Output.object`
 * via generateText (not generateObject).
 */
export async function runStructured<T>(args: StructuredRun<T>): Promise<T> {
  return withFallback(args.modelId, async (model) => {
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
  });
}

/** Plain-text generation through the same fallback chain. */
export async function runText(args: {
  instructions: string;
  prompt: string;
  modelId: string;
  maxTokens?: number;
}): Promise<string> {
  return withFallback(args.modelId, async (model) => {
    const { text } = await generateText({
      model,
      instructions: args.instructions,
      prompt: args.prompt,
      maxOutputTokens: args.maxTokens ?? 3072,
    });
    if (!text.trim()) throw new Error("Empty text output");
    return text;
  });
}

export function isZodError(err: unknown): err is ZodError {
  return err instanceof ZodError;
}
