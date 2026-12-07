import { z } from "zod";

export const REPLY_MAX = 4000;

export const conversationIdSchema = z.uuid({
  error: "Conversation not found.",
});

export const replyInputSchema = z.object({
  conversationId: conversationIdSchema,
  body: z
    .string({ error: "Write a reply." })
    .trim()
    .min(1, { error: "Write a reply." })
    .max(REPLY_MAX, { error: `Keep replies under ${REPLY_MAX} characters.` }),
});

export type ActionResult = { ok: true } | { ok: false; error: string };

export const ACTION_ERRORS = {
  notFound: "This Conversation doesn't exist or was removed.",
  closed:
    "This Conversation is closed. Closed Conversations can't be reopened.",
  failed: "Couldn't save that. Try again.",
  signedOut: "Your session ended. Sign in again.",
} as const;
