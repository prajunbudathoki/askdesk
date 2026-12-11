import {
  classifyPrompt,
  type MessageIntent,
  messageIntent,
  type PromptMessage,
} from "@askdesk/core";
import { z } from "zod";
import {
  type GenerateJson,
  generateJson,
  type ModelResult,
  ThinkingLevel,
} from "./gemini";

/** Structured output of `classify@1`. */
export const classifyOutput = z.object({
  intent: messageIntent,
  language: z
    .string()
    .describe("BCP-47 tag of the latest message's language, e.g. en, es"),
  reply: z
    .string()
    .optional()
    .describe("Only for small_talk and off_topic: the short reply to send"),
});

export type Classification = {
  intent: MessageIntent;
  language: string;
  /** Set for small_talk and off_topic only. */
  reply: string | null;
};

const REPLY_MAX = 500;
const LANGUAGE_MAX = 35;

/** Used when the model leaves out the reply it should have written. */
export const FALLBACK_REPLY = {
  small_talk: "Hi! What can I help you with?",
  off_topic:
    "Sorry, I can only help with questions about our product and service. I can connect you with a teammate if you'd like.",
} as const;

export const CLASSIFY_TIMEOUT_MS = 10_000;

/** Classifies the latest Visitor message (`messages` oldest first, ending with it). */
export async function classifyMessage(
  messages: readonly PromptMessage[],
  options: { generate?: GenerateJson; signal?: AbortSignal } = {},
): Promise<ModelResult<Classification>> {
  const generate = options.generate ?? generateJson;
  const result = await generate({
    task: "classify",
    system: classifyPrompt.system,
    contents: classifyPrompt.build(messages),
    schema: classifyOutput,
    maxOutputTokens: 200,
    thinkingLevel: ThinkingLevel.MINIMAL,
    timeoutMs: CLASSIFY_TIMEOUT_MS,
    signal: options.signal,
  });
  return { ...result, data: normalizeClassification(result.data) };
}

export function normalizeClassification(
  raw: z.infer<typeof classifyOutput>,
): Classification {
  const language = raw.language.trim().slice(0, LANGUAGE_MAX) || "en";
  if (raw.intent !== "small_talk" && raw.intent !== "off_topic")
    return { intent: raw.intent, language, reply: null };
  const reply = raw.reply?.trim().slice(0, REPLY_MAX);
  return {
    intent: raw.intent,
    language,
    reply: reply || FALLBACK_REPLY[raw.intent],
  };
}
