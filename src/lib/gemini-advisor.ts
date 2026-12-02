import { GoogleGenAI } from "@google/genai";

export const ADVISOR_MODELS = [
  "gemini-4-hydrogen",
  "gemini-4-argon",
  "gemini-3.5-flash-lite",
] as const;

export type AdvisorModel = (typeof ADVISOR_MODELS)[number];

export const PRIMARY_ADVISOR_MODEL: AdvisorModel = ADVISOR_MODELS[0];

export function isTransientModelError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return (
    message.includes("503") ||
    message.includes("429") ||
    /high demand|overloaded|temporarily unavailable|resource exhausted|rate limit/i.test(
      message
    )
  );
}

export async function withModelFallback<T>(
  apiKey: string,
  fn: (ai: GoogleGenAI, model: AdvisorModel) => Promise<T>
): Promise<{ result: T; model: AdvisorModel }> {
  const ai = new GoogleGenAI({ apiKey });
  let lastError: unknown;

  for (const model of ADVISOR_MODELS) {
    try {
      const result = await fn(ai, model);
      return { result, model };
    } catch (err) {
      lastError = err;
      if (!isTransientModelError(err)) {
        throw err;
      }
      console.warn(
        `Gemini model "${model}" returned transient error; trying fallback...`,
        err instanceof Error ? err.message : err
      );
    }
  }

  throw lastError;
}
