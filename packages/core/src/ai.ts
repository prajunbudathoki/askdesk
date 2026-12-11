import { z } from "zod";

/**
 * Pinned AI configuration (ADR 0004). Changing the embedding model, its
 * dimension or its task prefixes changes every vector: re-embed all Documents.
 */
export const EMBEDDING = {
  model: "nomic-embed-text",
  dimensions: 768,
  /** nomic-embed-text requires a task prefix on every input. */
  documentPrefix: "search_document: ",
  queryPrefix: "search_query: ",
} as const;

/** Gemini API (free tier) models; overridable by env for when Google renames them. */
export const GEMINI_DEFAULT_MODELS = {
  classify: "gemini-3.5-flash-lite",
  // gemini-3.6-flash allows only 20 requests per day on the free tier and
  // timed out often in testing; flash-lite grounded just as well, faster.
  answer: "gemini-3.5-flash-lite",
} as const;

/** Lifecycle of a Document (PRD §6 Knowledge). */
export const documentStatus = z.enum([
  "uploading",
  "processing",
  "ready",
  "failed",
]);
export type DocumentStatus = z.infer<typeof documentStatus>;

/** What happened on one Assistant turn (`assistant_turns.outcome`). */
export const assistantOutcome = z.enum([
  "answered",
  "small_talk",
  "declined",
  "handoff_requested",
  "handoff_no_passages",
  "handoff_no_documents",
  "handoff_limit",
  "error",
]);
export type AssistantOutcome = z.infer<typeof assistantOutcome>;

/** Assistant replies per Workspace per day (PRD §6 Limits). */
export const DAILY_ASSISTANT_REPLY_LIMIT = 1000;
