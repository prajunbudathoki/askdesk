import type { ConversationState, messageSender } from "@askdesk/core";
import { z } from "zod";

/** PRD §6 Limits. */
export const MESSAGE_MAX = 2000;
export const RATE_LIMIT_MESSAGES = 10;
export const RATE_LIMIT_WINDOW_SECONDS = 60;
export const PAGE_URL_MAX = 2000;

/** Visitor-facing copy. The handoff lines are PRD §5's. */
export const COPY = {
  slowDown: "You're sending messages quickly. Please wait a moment.",
  tooLong: `Messages can be up to ${MESSAGE_MAX.toLocaleString("en-US")} characters.`,
  empty: "Write a message first.",
  closed: "This Conversation is closed.",
  sendFailed: "Couldn't send. Check your connection and try again.",
  loadFailed: "Couldn't load your messages.",
  disclosure: "Replies may come from an AI. Conversations are stored.",
  handoffSystem: "Handed off to a Teammate",
  handoffAssistant: "A teammate will reply here soon.",
} as const;

export const messageBodySchema = z
  .string({ error: COPY.empty })
  .trim()
  .min(1, { error: COPY.empty })
  .max(MESSAGE_MAX, { error: COPY.tooLong });

export const sendMessageSchema = z.object({
  body: messageBodySchema,
  conversationId: z.uuid().optional(),
});

export const sessionRequestSchema = z.object({
  grant: z.string().min(1).max(4096),
  token: z.string().max(4096).optional(),
  page: z
    .object({
      url: z.string().max(8192).optional(),
      title: z.string().max(1000).optional(),
    })
    .optional(),
});

/**
 * The host page URL the client reported, kept only when it is on the origin
 * the grant was minted for (the client can't vouch for anything else).
 */
export function pageUrlForOrigin(
  url: string | undefined,
  origin: string,
): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.origin !== origin) return null;
    parsed.hash = "";
    const href = parsed.toString();
    return href.length <= PAGE_URL_MAX ? href : href.slice(0, PAGE_URL_MAX);
  } catch {
    return null;
  }
}

/** What the widget API returns. No sources, no Teammate ids. */
export type VisitorMessage = {
  id: string;
  sender: z.infer<typeof messageSender>;
  body: string;
  /** Assistant name for Assistant messages, first name for Teammates. */
  name: string | null;
  createdAt: string;
};

export type VisitorConversation = {
  id: string;
  state: ConversationState;
  createdAt: string;
  messages: VisitorMessage[];
};

export function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

/**
 * System lines quote Teammates' full names ("Alex Kim took over"); show
 * Visitors first names only.
 */
export function redactSystemLine(
  body: string,
  teammateNames: readonly string[],
): string {
  let out = body;
  const names = [...new Set(teammateNames.map((n) => n.trim()))]
    .filter((n) => n.includes(" "))
    .sort((a, b) => b.length - a.length);
  for (const full of names) {
    const first = firstName(full);
    if (first) out = out.split(full).join(first);
  }
  return out;
}
