import {
  type ConversationState,
  conversationState,
  type MessageRating,
  type MessageSender,
  type MessageSource,
  messageRating,
  messageSender,
  messageSource,
} from "@askdesk/core";
import { z } from "zod";
import { conversationIdSchema } from "@/lib/inbox/reply";
import { INBOX_TABS, type InboxTab } from "@/lib/inbox/tabs";
import type { WorkspaceDb } from "../with-workspace";

const LIST_LIMIT = 100;

export type InboxCounts = Record<InboxTab, number>;

export type ConversationListItem = {
  id: string;
  state: ConversationState;
  visitorLabelNumber: number;
  preview: string | null;
  previewSender: MessageSender | null;
  lastMessageAt: Date;
  handedOffAt: Date | null;
  closedAt: Date | null;
  handlingTeammateId: string | null;
  handlingTeammateName: string | null;
};

export type ThreadMessage = {
  id: string;
  sender: MessageSender;
  teammateId: string | null;
  teammateName: string | null;
  body: string;
  sources: MessageSource[] | null;
  rating: MessageRating | null;
  createdAt: Date;
};

export type ConversationDetail = {
  id: string;
  state: ConversationState;
  handlingTeammateId: string | null;
  handlingTeammateName: string | null;
  handedOffAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  lastMessageAt: Date;
  visitor: {
    id: string;
    labelNumber: number;
    firstSeenAt: Date;
    lastSeenAt: Date;
    lastPageUrl: string | null;
    browser: string | null;
    os: string | null;
  };
  messages: ThreadMessage[];
  pastConversations: {
    id: string;
    state: ConversationState;
    createdAt: Date;
  }[];
};

const sourcesSchema = z.array(messageSource);

function parseSources(value: unknown): MessageSource[] | null {
  if (value == null) return null;
  const parsed = sourcesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Counts for every Inbox tab, in one query. */
export async function getInboxCounts(
  db: WorkspaceDb,
  teammateId: string,
): Promise<InboxCounts> {
  const row = await db
    .selectFrom("conversations")
    .select((eb) => [
      eb.fn
        .countAll<string>()
        .filterWhere("state", "=", "waiting")
        .as("waiting"),
      eb.fn
        .countAll<string>()
        .filterWhere("state", "in", ["ai_answering", "human"])
        .as("open"),
      eb.fn
        .countAll<string>()
        .filterWhere((w) =>
          w.and([
            w("state", "in", [...INBOX_TABS.mine.states]),
            w("handling_teammate_id", "=", teammateId),
          ]),
        )
        .as("mine"),
      eb.fn.countAll<string>().filterWhere("state", "=", "closed").as("closed"),
    ])
    .executeTakeFirstOrThrow();
  return {
    waiting: Number(row.waiting),
    open: Number(row.open),
    mine: Number(row.mine),
    closed: Number(row.closed),
  };
}

/** One Inbox tab's Conversations, with the latest non-system message as preview. */
export async function listConversations(
  db: WorkspaceDb,
  tab: InboxTab,
  teammateId: string,
  limit: number = LIST_LIMIT,
): Promise<ConversationListItem[]> {
  const spec = INBOX_TABS[tab];
  let query = db
    .selectFrom("conversations as c")
    .innerJoin("visitors as v", (j) =>
      j
        .onRef("v.id", "=", "c.visitor_id")
        .onRef("v.workspace_id", "=", "c.workspace_id"),
    )
    .leftJoinLateral(
      (eb) =>
        eb
          .selectFrom("messages as m")
          .select(["m.body", "m.sender"])
          .whereRef("m.conversation_id", "=", "c.id")
          .whereRef("m.workspace_id", "=", "c.workspace_id")
          .where("m.sender", "<>", "system")
          .orderBy("m.created_at", "desc")
          .limit(1)
          .as("last"),
      (j) => j.onTrue(),
    )
    .select([
      "c.id",
      "c.state",
      "c.last_message_at",
      "c.handed_off_at",
      "c.closed_at",
      "c.handling_teammate_id",
      "c.handling_teammate_name",
      "v.label_number",
      "last.body as preview",
      "last.sender as preview_sender",
    ])
    .where("c.state", "in", [...spec.states]);
  if (spec.mine) query = query.where("c.handling_teammate_id", "=", teammateId);
  const rows = await query
    .orderBy(`c.${spec.orderBy}`, (ob) =>
      spec.direction === "asc" ? ob.asc().nullsLast() : ob.desc().nullsLast(),
    )
    .orderBy("c.id")
    .limit(limit)
    .execute();

  return rows.map((r) => ({
    id: r.id,
    state: conversationState.parse(r.state),
    visitorLabelNumber: r.label_number,
    preview: r.preview,
    previewSender: r.preview_sender
      ? messageSender.parse(r.preview_sender)
      : null,
    lastMessageAt: r.last_message_at,
    handedOffAt: r.handed_off_at,
    closedAt: r.closed_at,
    handlingTeammateId: r.handling_teammate_id,
    handlingTeammateName: r.handling_teammate_name,
  }));
}

/**
 * One Conversation with its Visitor, messages and the Visitor's other
 * Conversations. Null for a malformed id or one outside this Workspace (RLS
 * hides it), so a forged id is indistinguishable from a missing one.
 */
export async function getConversation(
  db: WorkspaceDb,
  conversationId: string,
): Promise<ConversationDetail | null> {
  if (!conversationIdSchema.safeParse(conversationId).success) return null;

  const c = await db
    .selectFrom("conversations as c")
    .innerJoin("visitors as v", (j) =>
      j
        .onRef("v.id", "=", "c.visitor_id")
        .onRef("v.workspace_id", "=", "c.workspace_id"),
    )
    .select([
      "c.id",
      "c.state",
      "c.handling_teammate_id",
      "c.handling_teammate_name",
      "c.handed_off_at",
      "c.closed_at",
      "c.created_at",
      "c.last_message_at",
      "v.id as visitor_id",
      "v.label_number",
      "v.first_seen_at",
      "v.last_seen_at",
      "v.last_page_url",
      "v.browser",
      "v.os",
    ])
    .where("c.id", "=", conversationId)
    .executeTakeFirst();
  if (!c) return null;

  const [messages, past] = await Promise.all([
    db
      .selectFrom("messages")
      .select([
        "id",
        "sender",
        "teammate_id",
        "teammate_name",
        "body",
        "sources",
        "rating",
        "created_at",
      ])
      .where("conversation_id", "=", conversationId)
      .orderBy("created_at")
      .orderBy("id")
      .execute(),
    db
      .selectFrom("conversations")
      .select(["id", "state", "created_at"])
      .where("visitor_id", "=", c.visitor_id)
      .where("id", "<>", conversationId)
      .orderBy("created_at", "desc")
      .limit(20)
      .execute(),
  ]);

  return {
    id: c.id,
    state: conversationState.parse(c.state),
    handlingTeammateId: c.handling_teammate_id,
    handlingTeammateName: c.handling_teammate_name,
    handedOffAt: c.handed_off_at,
    closedAt: c.closed_at,
    createdAt: c.created_at,
    lastMessageAt: c.last_message_at,
    visitor: {
      id: c.visitor_id,
      labelNumber: c.label_number,
      firstSeenAt: c.first_seen_at,
      lastSeenAt: c.last_seen_at,
      lastPageUrl: c.last_page_url,
      browser: c.browser,
      os: c.os,
    },
    messages: messages.map((m) => ({
      id: m.id,
      sender: messageSender.parse(m.sender),
      teammateId: m.teammate_id,
      teammateName: m.teammate_name,
      body: m.body,
      sources: parseSources(m.sources),
      rating: m.rating ? messageRating.parse(m.rating) : null,
      createdAt: m.created_at,
    })),
    pastConversations: past.map((p) => ({
      id: p.id,
      state: conversationState.parse(p.state),
      createdAt: p.created_at,
    })),
  };
}
