import { z } from "zod";

// Domain vocabulary from GLOSSARY.md. Keep names identical in code and UI.

export const conversationState = z.enum([
  "ai_answering",
  "waiting",
  "human",
  "closed",
]);
export type ConversationState = z.infer<typeof conversationState>;

export const messageIntent = z.enum([
  "support_question",
  "small_talk",
  "human_request",
  "off_topic",
]);
export type MessageIntent = z.infer<typeof messageIntent>;

export const teammateRole = z.enum(["owner", "member"]);
export type TeammateRole = z.infer<typeof teammateRole>;

/** Forward-only order (PRD §5): ai_answering → waiting → human → closed. */
const STATE_ORDER: Record<ConversationState, number> = {
  ai_answering: 0,
  waiting: 1,
  human: 2,
  closed: 3,
};

/**
 * Whether a Conversation may move from `from` to `to`. States only move
 * forward; AI answering may skip straight to Human (a Teammate reply) or
 * Closed. Staying in place is not a move.
 */
export function canMoveTo(
  from: ConversationState,
  to: ConversationState,
): boolean {
  return STATE_ORDER[to] > STATE_ORDER[from];
}

export const messageSender = z.enum([
  "visitor",
  "assistant",
  "teammate",
  "system",
]);
export type MessageSender = z.infer<typeof messageSender>;

export const messageRating = z.enum(["up", "down"]);
export type MessageRating = z.infer<typeof messageRating>;

/** Snapshot of one Passage an Assistant message used (`messages.sources`). */
export const messageSource = z.object({
  documentName: z.string(),
  excerpt: z.string(),
  deleted: z.boolean().optional(),
});
export type MessageSource = z.infer<typeof messageSource>;
export * from "./ai";
export * from "./prompts";
