import { createOpenAI } from "@ai-sdk/openai";

export const KILO_BASE_URL =
  process.env.KILO_BASE_URL ?? "https://ai-gateway.kilo.ai/api/v1";

/**
 * Kilo AI Gateway — single OpenAI-compatible endpoint.
 * Primary: BYOK google key (free Google AI Studio tier) → $0 billed by Kilo.
 */
export const kilo = createOpenAI({
  baseURL: KILO_BASE_URL,
  apiKey: process.env.KILO_API_KEY ?? "anonymous",
});

/**
 * Same gateway without a real credential — reaches the free `kilo-auto/free`
 * tier. Used automatically when the stored key is missing/expired/invalid so
 * gates never hard-fail on auth alone.
 */
export const kiloAnonymous = createOpenAI({
  baseURL: KILO_BASE_URL,
  apiKey: "anonymous",
});

export const FAST_MODEL_ID =
  process.env.KILO_MODEL_FAST ?? "google/gemini-3.5-flash";

export const STRONG_MODEL_ID =
  process.env.KILO_MODEL_STRONG ?? "google/gemini-2.5-pro";

/**
 * Fallback chain (all $0 via Kilo):
 * primary BYOK → kilo-auto/free (⚠️ may log upstream — no private data).
 * Note: free models are reasoning-heavy — keep maxOutputTokens ≥ 2048.
 */
export function modelChain(primary: string): string[] {
  const chain = [primary, "kilo-auto/free"];
  return [...new Set(chain)];
}

export function fastModel() {
  return kilo(FAST_MODEL_ID);
}

export function strongModel() {
  return kilo(STRONG_MODEL_ID);
}
