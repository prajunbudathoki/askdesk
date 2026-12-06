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
