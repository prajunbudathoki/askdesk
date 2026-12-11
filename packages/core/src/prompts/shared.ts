import type { MessageSender } from "../index";

/** Messages a prompt sees: the current Conversation's last few, oldest first. */
export type PromptMessage = { sender: MessageSender; body: string };

/** PRD §5: classification (and answers) see the last 10 messages. */
export const CONTEXT_MESSAGES = 10;

/**
 * Wraps untrusted data (Visitor text, Passages) as JSON inside tags. `<` is
 * escaped (still valid JSON) so no text can close the tag and pose as
 * instructions.
 */
export function untrusted(data: unknown): string {
  const json = JSON.stringify(data, null, 1).replace(/</g, "\\u003c");
  return `<untrusted_data>\n${json}\n</untrusted_data>`;
}

/** The last CONTEXT_MESSAGES messages, split into earlier ones and the latest. */
export function contextWindow(messages: readonly PromptMessage[]): {
  earlier: { from: MessageSender; text: string }[];
  latest: string;
} {
  const window = messages.slice(-CONTEXT_MESSAGES);
  const latest = window.at(-1);
  if (latest?.sender !== "visitor")
    throw new Error("prompt context must end with a Visitor message");
  return {
    earlier: window.slice(0, -1).map((m) => ({ from: m.sender, text: m.body })),
    latest: latest.body,
  };
}
