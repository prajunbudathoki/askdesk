import type { VisitorConversation } from "./messages";

/** Browser-side helpers for the embedded widget (runs inside the iframe). */

export const POLL_OPEN_MS = 4_000;
export const POLL_CLOSED_MS = 30_000;
/** While the Assistant is working on a reply. */
export const POLL_TYPING_MS = 1_500;
/** How long "… is typing" shows (and fast polling lasts) for one message. */
export const TYPING_MAX_MS = 45_000;
/** Server age past which a message no longer shows "typing" (e.g. after a reload). */
const TYPING_STALE_MS = 120_000;

// localStorage inside the iframe is partitioned by the host site in modern
// browsers, matching "same browser on the same site" (TECH-STACK §4).
const tokenKey = (wid: string) => `askdesk:${wid}:token`;
const seenKey = (wid: string) => `askdesk:${wid}:seen`;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked (private mode, third-party storage off): the widget
    // still works for this page view.
  }
}

export const storage = {
  token: (wid: string) => read(tokenKey(wid)),
  setToken: (wid: string, token: string | null) => write(tokenKey(wid), token),
  seen: (wid: string) => read(seenKey(wid)),
  setSeen: (wid: string, id: string) => write(seenKey(wid), id),
};

/** The newest Teammate message across Conversations (newest first), if any. */
export function latestTeammateMessageId(
  conversations: readonly VisitorConversation[],
): string | null {
  for (const c of conversations) {
    for (let i = c.messages.length - 1; i >= 0; i--) {
      if (c.messages[i].sender === "teammate") return c.messages[i].id;
    }
  }
  return null;
}

/** Messages from the host page's loader script. */
export type HostMessage = {
  type: "askdesk:host";
  mobile: boolean;
  url?: string;
  title?: string;
};

export function parseHostMessage(data: unknown): HostMessage | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (d.type !== "askdesk:host") return null;
  return {
    type: "askdesk:host",
    mobile: d.mobile === true,
    url: typeof d.url === "string" ? d.url.slice(0, 8192) : undefined,
    title: typeof d.title === "string" ? d.title.slice(0, 300) : undefined,
  };
}

/**
 * The Visitor message the Assistant is answering, if any: the latest
 * Conversation is in AI answering and its newest message is the Visitor's.
 */
export function awaitingAssistant(
  conversations: readonly VisitorConversation[],
  nowMs: number,
): string | null {
  const latest = conversations[0];
  if (latest?.state !== "ai_answering") return null;
  const last = latest.messages.at(-1);
  if (last?.sender !== "visitor") return null;
  const age = nowMs - Date.parse(last.createdAt);
  return age < TYPING_STALE_MS ? last.id : null;
}
