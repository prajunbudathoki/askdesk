import {
  answerPrompt,
  type MessageSource,
  type PromptMessage,
  type PromptPassage,
} from "@askdesk/core";
import { z } from "zod";
import {
  type GenerateJson,
  generateJson,
  type ModelResult,
  ThinkingLevel,
} from "./gemini";
import type { RetrievedPassage } from "./retrieve";

/** Structured output of `answer@1`. */
export const answerOutput = z.object({
  answerable: z
    .boolean()
    .describe("false when the passages don't answer the question"),
  answer: z.string().describe("The reply, or empty when not answerable"),
  passageIds: z
    .array(z.string())
    .describe("Ids of the passages the answer uses"),
});
export type AnswerOutput = z.infer<typeof answerOutput>;

export const ANSWER_TIMEOUT_MS = 25_000;
const ANSWER_MAX = 2000;
const EXCERPT_MAX = 300;

/** Short labels instead of UUIDs: easier for the model to cite exactly. */
const label = (index: number) => `p${index + 1}`;

export function toPromptPassages(
  passages: readonly RetrievedPassage[],
): PromptPassage[] {
  return passages.map((p, i) => ({
    id: label(i),
    document: p.documentName,
    heading: p.heading,
    text: p.content,
  }));
}

export async function generateAnswer(
  input: {
    messages: readonly PromptMessage[];
    passages: readonly RetrievedPassage[];
    language: string;
  },
  options: { generate?: GenerateJson; signal?: AbortSignal } = {},
): Promise<ModelResult<AnswerOutput>> {
  const generate = options.generate ?? generateJson;
  return generate({
    task: "answer",
    system: answerPrompt.system,
    contents: answerPrompt.build({
      messages: input.messages,
      passages: toPromptPassages(input.passages),
      language: input.language,
    }),
    schema: answerOutput,
    maxOutputTokens: 800,
    // Higher levels took ~36 s on gemini-3.6-flash and could spend the whole
    // output budget thinking, returning no text.
    thinkingLevel: ThinkingLevel.MINIMAL,
    timeoutMs: ANSWER_TIMEOUT_MS,
    signal: options.signal,
  });
}

export type ValidAnswer =
  | { ok: true; answer: string; used: RetrievedPassage[] }
  | { ok: false };

/**
 * Accepts an answer only when it says it's answerable, isn't empty, and cites
 * at least one Passage, all from the retrieved set. Anything else hands off.
 */
export function validateAnswer(
  output: AnswerOutput,
  passages: readonly RetrievedPassage[],
): ValidAnswer {
  const answer = output.answer.trim();
  if (!output.answerable || !answer || output.passageIds.length === 0)
    return { ok: false };
  const byLabel = new Map(passages.map((p, i) => [label(i), p]));
  const used: RetrievedPassage[] = [];
  for (const id of new Set(output.passageIds.map((s) => s.trim()))) {
    const passage = byLabel.get(id);
    if (!passage) return { ok: false };
    used.push(passage);
  }
  return { ok: true, answer: answer.slice(0, ANSWER_MAX), used };
}

/** The `messages.sources` snapshot Teammates see under the reply. */
export function toSources(used: readonly RetrievedPassage[]): MessageSource[] {
  return used.map((p) => ({
    documentName: p.documentName,
    excerpt: excerpt(p.content),
  }));
}

export function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= EXCERPT_MAX
    ? flat
    : `${flat.slice(0, EXCERPT_MAX - 1).trimEnd()}…`;
}
