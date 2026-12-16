import { GoogleGenAI } from "@google/genai";
import type { ZodType } from "zod";
import {
  generateOpenAiCompatibleJson,
  generatePiJson,
  getConfiguredLlmProvider,
  isLlmConfigured,
  type LlmGenerationParams,
  type LlmProviderId,
  type RawGeneration,
} from "./providers.ts";

let geminiClient: GoogleGenAI | null = null;

/**
 * Lazily creates the Gemini client so free/local text providers can run
 * without a GEMINI_API_KEY. Live Voice and Gemini TTS still require the key.
 */
export function getGeminiAi(): GoogleGenAI {
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

export { getConfiguredLlmProvider, isLlmConfigured };
export type { LlmProviderId };

export function getConfiguredGeminiModel(): string {
  return process.env.GEMINI_MODEL || process.env.GEMINI_LLM_MODEL || "gemini-4-hydrogen";
}

/** The active text model, used for cache/prompt-version hashing. */
export function getConfiguredModel(): string {
  const provider = getConfiguredLlmProvider();
  if (provider === "gemini") return getConfiguredGeminiModel();
  if (provider === "openai-compatible") {
    return `openai-compatible:${process.env.LLM_MODEL?.trim() || "unconfigured"}`;
  }
  return `pi:${process.env.PI_MODEL?.trim() || "unconfigured"}`;
}

export function getConfiguredLiveModel(): string {
  return process.env.GEMINI_LIVE_MODEL || "gemini-2.5-flash-native-audio-preview-09-2025";
}

export interface StructuredGenResult<T> {
  data: T;
  inputChars: number;
  outputChars: number;
}

async function generateGeminiJson(
  params: LlmGenerationParams,
): Promise<RawGeneration> {
  const turn = await getGeminiAi().interactions.create({
    model: getConfiguredGeminiModel(),
    input: params.userPrompt,
    system_instruction: params.systemInstruction,
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: params.jsonSchema,
    },
    generation_config: {
      thinking_level: "low",
    },
    store: false,
  });

  return { text: turn.output_text?.trim() ?? "" };
}

async function generateRaw(
  provider: LlmProviderId,
  params: LlmGenerationParams,
): Promise<RawGeneration> {
  if (provider === "gemini") return generateGeminiJson(params);
  if (provider === "openai-compatible") return generateOpenAiCompatibleJson(params);
  return generatePiJson(params);
}

export async function generateStructuredJson<T>(params: {
  systemInstruction: string;
  userPrompt: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: ZodType<T>;
}): Promise<StructuredGenResult<T>> {
  const provider = getConfiguredLlmProvider();
  if (provider === "gemini" && !process.env.GEMINI_API_KEY) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Set it in .env, or configure an OpenAI-compatible or Pi provider (see .env.example).",
    );
  }

  let totalInputChars = params.systemInstruction.length + params.userPrompt.length;
  let totalOutputChars = 0;

  const firstTurn = await generateRaw(provider, {
    systemInstruction: params.systemInstruction,
    userPrompt: params.userPrompt,
    jsonSchema: params.jsonSchema,
  });
  const rawText = firstTurn.text.trim();
  totalOutputChars += rawText.length;

  const firstAttempt = tryParseAndValidate(rawText, params.zodSchema);
  if (firstAttempt.ok) {
    return {
      data: firstAttempt.data,
      inputChars: totalInputChars,
      outputChars: totalOutputChars,
    };
  }

  // Automatic 1-retry repair passing validation errors back to the provider.
  const repairPrompt = `Your previous JSON failed schema validation.\nErrors:\n${firstAttempt.error}\n\nOriginal output:\n${rawText}\n\nReturn ONLY corrected JSON matching the schema.`;
  totalInputChars += repairPrompt.length;

  const repairTurn = await generateRaw(provider, {
    systemInstruction: params.systemInstruction,
    userPrompt: repairPrompt,
    jsonSchema: params.jsonSchema,
  });
  const repairedText = repairTurn.text.trim();
  totalOutputChars += repairedText.length;

  const secondAttempt = tryParseAndValidate(repairedText, params.zodSchema);
  if (secondAttempt.ok) {
    return {
      data: secondAttempt.data,
      inputChars: totalInputChars,
      outputChars: totalOutputChars,
    };
  }

  throw new Error(`AI output failed structured validation after retry: ${secondAttempt.error}`);
}

function tryParseAndValidate<T>(
  raw: string,
  schema: ZodType<T>,
): { ok: true; data: T } | { ok: false; error: string } {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    // Weaker/free models often emit explicit nulls for unused optional keys.
    // Treat them as absent; no InkLab schema requires a null value.
    const normalized = dropNullObjectKeys(parsed);
    const result = schema.safeParse(normalized);
    if (result.success) {
      return { ok: true, data: result.data };
    }
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    return { ok: false, error: issues };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid JSON syntax",
    };
  }
}

/** Recursively removes object keys whose value is null (array slots are kept). */
function dropNullObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropNullObjectKeys);
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) {
      if (child === null) continue;
      result[key] = dropNullObjectKeys(child);
    }
    return result;
  }
  return value;
}
