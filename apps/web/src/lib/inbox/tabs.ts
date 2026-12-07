import type { ConversationState } from "@askdesk/core";
import { z } from "zod";

export const inboxTab = z.enum(["waiting", "open", "mine", "closed"]);
export type InboxTab = z.infer<typeof inboxTab>;

type TabSpec = {
  label: string;
  states: readonly ConversationState[];
  /** Only Conversations where the viewer is the Handling Teammate. */
  mine: boolean;
  orderBy: "handed_off_at" | "last_message_at" | "closed_at";
  direction: "asc" | "desc";
  empty: string;
};

/** Inbox tabs (PRD §6 Dashboard). Drives both the SQL and the UI. */
export const INBOX_TABS: Record<InboxTab, TabSpec> = {
  // Oldest wait first: the Visitor who has waited longest is answered first.
  waiting: {
    label: "Waiting",
    states: ["waiting"],
    mine: false,
    orderBy: "handed_off_at",
    direction: "asc",
    empty: "No one is waiting.",
  },
  open: {
    label: "Open",
    states: ["ai_answering", "human"],
    mine: false,
    orderBy: "last_message_at",
    direction: "desc",
    empty: "No open Conversations.",
  },
  mine: {
    label: "Mine",
    states: ["human"],
    mine: true,
    orderBy: "last_message_at",
    direction: "desc",
    empty: "You're not handling any Conversations.",
  },
  closed: {
    label: "Closed",
    states: ["closed"],
    mine: false,
    orderBy: "closed_at",
    direction: "desc",
    empty: "No closed Conversations yet.",
  },
};

export const INBOX_TAB_ORDER = inboxTab.options;

/** `?tab=` → tab, defaulting to Waiting. */
export function parseTab(value: string | undefined): InboxTab {
  const parsed = inboxTab.safeParse(value);
  return parsed.success ? parsed.data : "waiting";
}

/** Which tab a Conversation lands in (excluding Mine), for redirects after a mutation. */
export function tabForState(state: ConversationState): InboxTab {
  if (state === "waiting") return "waiting";
  if (state === "closed") return "closed";
  return "open";
}

/**
 * Where to follow a Conversation after a Teammate reply. A reply moves it to
 * `human`, which shows in Open and Mine; from any other tab, go to Open.
 */
export function tabAfterReply(tab: InboxTab): InboxTab {
  return tab === "open" || tab === "mine" ? tab : "open";
}
