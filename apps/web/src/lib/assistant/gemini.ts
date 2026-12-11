import "server-only";
import { GEMINI_DEFAULT_MODELS } from "@askdesk/core";
import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { AssistantError } from "./errors";

// Gemini API free tier through the official SDK (ADR 0004). Don't set
// temperature/topP/topK: deprecated on current models, rejected by later ones.

export type GeminiTask = keyof typeof GEMINI_DEFAULT_MODELS;

export type ModelResult<T> = {
  data: T;
  model: string;
  inputTokens: number;
  outputTokens: number;
};

export type JsonRequest<S extends z.ZodType> = {
  task: GeminiTask;
  system: string;
  contents: string;
  schema: S;
  maxOutputTokens: number;
  thinkingLevel: ThinkingLevel;
  timeoutMs: number;
  signal?: AbortSignal;
};

/** A model call returning validated JSON; swapped for a fake in tests. */
export type GenerateJson = <S extends z.ZodType>(
  request: JsonRequest<S>,
) => Promise<ModelResult<z.infer<S>>>;

export { ThinkingLevel };

/** The model for a task: env override (when Google renames models), else the pinned default. */
export function geminiModel(task: GeminiTask): string {
  const override =
    task === "classify"
      ? process.env.GEMINI_CLASSIFY_MODEL
      : process.env.GEMINI_ANSWER_MODEL;
  return override?.trim() || GEMINI_DEFAULT_MODELS[task];
}

let cached: { key: string; client: GoogleGenAI } | null = null;

function client(): GoogleGenAI {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key)
    throw new AssistantError("not_configured", "Gemini isn't configured");
  if (cached?.key !== key)
    cached = { key, client: new GoogleGenAI({ apiKey: key }) };
  return cached.client;
}

/** Gemini accepts JSON Schema minus `$`-keywords other than $id/$defs/$ref/$anchor. */
export function toGeminiSchema(schema: z.ZodType): unknown {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<
    string,
    unknown
  >;
  return rest;
}

export const generateJson: GenerateJson = async (request) => {
  const ai = client();
  const model = geminiModel(request.task);
  const signal = request.signal
    ? AbortSignal.any([request.signal, AbortSignal.timeout(request.timeoutMs)])
    : AbortSignal.timeout(request.timeoutMs);

  let response: Awaited<ReturnType<typeof ai.models.generateContent>>;
  try {
    response = await ai.models.generateContent({
      model,
      contents: request.contents,
      config: {
        systemInstruction: request.system,
        maxOutputTokens: request.maxOutputTokens,
        responseMimeType: "application/json",
        responseJsonSchema: toGeminiSchema(request.schema),
        thinkingConfig: { thinkingLevel: request.thinkingLevel },
        abortSignal: signal,
        httpOptions: {
          timeout: request.timeoutMs,
          // One retry on transient server errors. Not on 429: a free-tier
          // rate limit doesn't clear within a second; hand off instead.
          retryOptions: {
            attempts: 2,
            initialDelay: 0.5,
            httpStatusCodes: [408, 500, 502, 503, 504],
          },
        },
      },
    });
  } catch (error) {
    throw toAssistantError(error, signal);
  }

  const text = response.text;
  if (!text?.trim())
    throw new AssistantError("bad_output", "Gemini returned no text");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = undefined;
  }
  const result = request.schema.safeParse(parsed);
  if (!result.success)
    throw new AssistantError("bad_output", "Gemini returned invalid output");

  const usage = response.usageMetadata;
  return {
    data: result.data,
    model,
    inputTokens: usage?.promptTokenCount ?? 0,
    outputTokens:
      (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
  };
};

/** Maps SDK and network failures to short, secret-free errors. */
export function toAssistantError(
  error: unknown,
  signal?: AbortSignal,
): AssistantError {
  if (error instanceof AssistantError) return error;
  if (error instanceof ApiError) {
    if (error.status === 429)
      return new AssistantError("rate_limited", "Gemini rate limit (429)");
    return new AssistantError("model_error", `Gemini error ${error.status}`);
  }
  const name = error instanceof Error ? error.name : "";
  if (signal?.aborted || name === "TimeoutError" || name === "AbortError")
    return new AssistantError("timeout", "Gemini timed out");
  return new AssistantError("model_error", "Gemini request failed");
}
