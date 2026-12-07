import type { ConversationState, MessageSender } from "@askdesk/core";
import type { InboxTab } from "./tabs";

/** UI labels for Conversation states (GLOSSARY terms). */
export const STATE_LABEL: Record<ConversationState, string> = {
  ai_answering: "AI answering",
  waiting: "Waiting",
  human: "Human",
  closed: "Closed",
};

/**
 * State colors as marks (DESIGN §2): the dot carries the color; only Closed's
 * label recedes to muted because its grey fails contrast as text.
 */
export const STATE_DOT: Record<ConversationState, string> = {
  ai_answering: "bg-state-ai",
  waiting: "bg-state-waiting",
  human: "bg-state-human",
  closed: "bg-state-closed",
};

export const STATE_TEXT: Record<ConversationState, string> = {
  ai_answering: "text-state-ai",
  waiting: "text-state-waiting",
  human: "text-state-human",
  closed: "text-muted-foreground",
};

/** `/dashboard/inbox?tab=…&c=…`. Waiting is the default tab, so it is omitted. */
export function inboxHref(tab: InboxTab, conversationId?: string): string {
  const params = new URLSearchParams();
  if (tab !== "waiting") params.set("tab", tab);
  if (conversationId) params.set("c", conversationId);
  const qs = params.toString();
  return qs ? `/dashboard/inbox?${qs}` : "/dashboard/inbox";
}

/** First value of a search param (`?c=a&c=b` → "a"). */
export function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Sender prefix for a list preview. "You: " only when the Teammate message is
 * from a Conversation the viewer is handling.
 */
export function previewPrefix(
  sender: MessageSender | null,
  handlingTeammateId: string | null,
  viewerId: string,
): string {
  if (sender === "assistant") return "Assistant: ";
  if (sender === "teammate" && handlingTeammateId === viewerId) return "You: ";
  return "";
}
