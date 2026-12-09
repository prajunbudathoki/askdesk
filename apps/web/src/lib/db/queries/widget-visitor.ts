import { conversationState, messageSender } from "@askdesk/core";
import { sql } from "kysely";
import { isOriginAllowed } from "@/lib/settings/domains";
import {
  COPY,
  firstName,
  RATE_LIMIT_MESSAGES,
  RATE_LIMIT_WINDOW_SECONDS,
  redactSystemLine,
  type VisitorConversation,
} from "@/lib/widget/runtime/messages";
import type { WidgetSettings } from "@/lib/widget/settings";
import type { WorkspaceDb } from "../with-workspace";

// Widget (Visitor-side) queries. Every caller runs inside
// withWorkspace(wid) with `wid` from a verified grant or visitor token.

// clock_timestamp(), not now(): rows written in one transaction keep their
// order (visitor message → handoff line → Assistant line).
const tick = sql<Date>`clock_timestamp()`;
const currentWorkspace = sql<string>`current_setting('app.workspace_id', true)`;

export const CONVERSATIONS_LIMIT = 20;
const SEEN_THROTTLE = sql`interval '5 minutes'`;

export type EmbedWorkspace = {
  settings: WidgetSettings;
  domains: string[];
};

/** The Workspace's public widget settings and Allowed domains; null if it doesn't exist. */
export async function getEmbedWorkspace(
  db: WorkspaceDb,
): Promise<EmbedWorkspace | null> {
  const row = await db
    .selectFrom("workspaces")
    .select(["assistant_name", "accent_color", "greeting"])
    .executeTakeFirst();
  if (!row) return null;
  return {
    settings: {
      assistantName: row.assistant_name,
      accentColor: row.accent_color,
      greeting: row.greeting,
    },
    domains: await listDomains(db),
  };
}

async function listDomains(db: WorkspaceDb): Promise<string[]> {
  const rows = await db
    .selectFrom("allowed_domains")
    .select("domain")
    .execute();
  return rows.map((r) => r.domain);
}

/** Whether `origin` may still use the widget (an Owner may have removed it). */
export async function isOriginStillAllowed(
  db: WorkspaceDb,
  origin: string,
): Promise<boolean> {
  return isOriginAllowed(origin, await listDomains(db));
}

/** Records that the widget started on `origin`, at most every 5 minutes. */
export async function markWidgetSeen(
  db: WorkspaceDb,
  workspaceId: string,
  origin: string,
): Promise<void> {
  await db
    .updateTable("workspaces")
    .set({
      widget_last_seen_at: sql<Date>`now()`,
      widget_last_seen_origin: origin,
    })
    .where("id", "=", workspaceId)
    .where((eb) =>
      eb.or([
        eb("widget_last_seen_at", "is", null),
        eb("widget_last_seen_at", "<", sql<Date>`now() - ${SEEN_THROTTLE}`),
        eb("widget_last_seen_origin", "is distinct from", origin),
      ]),
    )
    .execute();
}

export type VisitorDetails = {
  pageUrl: string | null;
  browser: string | null;
  os: string | null;
};

/**
 * Refreshes a known Visitor, or creates one when `visitorId` is null or no
 * longer exists in this Workspace. Returns the Visitor's id.
 */
export async function upsertVisitor(
  db: WorkspaceDb,
  visitorId: string | null,
  details: VisitorDetails,
): Promise<string> {
  const values = {
    last_seen_at: sql<Date>`now()`,
    browser: details.browser,
    os: details.os,
    ...(details.pageUrl ? { last_page_url: details.pageUrl } : {}),
  };
  if (visitorId) {
    const updated = await db
      .updateTable("visitors")
      .set(values)
      .where("id", "=", visitorId)
      .returning("id")
      .executeTakeFirst();
    if (updated) return updated.id;
  }
  const created = await db
    .insertInto("visitors")
    .values({ workspace_id: currentWorkspace, ...values })
    .returning("id")
    .executeTakeFirstOrThrow();
  return created.id;
}

/** The Visitor's latest Conversations, newest first, as the Visitor may see them. */
export async function listVisitorConversations(
  db: WorkspaceDb,
  visitorId: string,
): Promise<VisitorConversation[]> {
  const conversations = await db
    .selectFrom("conversations")
    .select(["id", "state", "created_at", "handling_teammate_name"])
    .where("visitor_id", "=", visitorId)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(CONVERSATIONS_LIMIT)
    .execute();
  if (conversations.length === 0) return [];

  const workspace = await db
    .selectFrom("workspaces")
    .select("assistant_name")
    .executeTakeFirst();
  const messages = await db
    .selectFrom("messages")
    .select(["id", "conversation_id", "sender", "body", "teammate_name"])
    .select("created_at")
    .where(
      "conversation_id",
      "in",
      conversations.map((c) => c.id),
    )
    .orderBy("created_at")
    .orderBy("id")
    .execute();
  const assistantName = workspace?.assistant_name ?? "Assistant";

  return conversations.map((c) => {
    const own = messages.filter((m) => m.conversation_id === c.id);
    const teammateNames = [
      c.handling_teammate_name,
      ...own.map((m) => m.teammate_name),
    ].filter((n): n is string => !!n);
    return {
      id: c.id,
      state: conversationState.parse(c.state),
      createdAt: c.created_at.toISOString(),
      messages: own.map((m) => {
        const sender = messageSender.parse(m.sender);
        return {
          id: m.id,
          sender,
          body:
            sender === "system"
              ? redactSystemLine(m.body, teammateNames)
              : m.body,
          name:
            sender === "assistant"
              ? assistantName
              : sender === "teammate"
                ? firstName(m.teammate_name)
                : null,
          createdAt: m.created_at.toISOString(),
        };
      }),
    };
  });
}

export type PostMessageOutcome =
  | { ok: true; conversationId: string; created: boolean }
  | { ok: false; reason: "rate_limited" | "visitor_not_found" | "not_found" };

/**
 * Saves a Visitor message (TECH-STACK §8 Flow B, minus the Assistant).
 *
 * 1. Locks the Visitor row so concurrent sends from one Visitor serialize,
 *    then applies the per-Visitor rate limit (PRD §6 Limits).
 * 2. With an open `conversationId` of this Visitor's: appends. Waiting and
 *    Human stay put; the Assistant stays quiet.
 * 3. Otherwise (none, or Closed: never reopened) starts a new Conversation.
 *
 * The Assistant isn't available yet, so a Conversation that would be in AI
 * answering is handed off right away (PRD §5 Handoff, like "no Documents").
 */
export async function postVisitorMessage(
  db: WorkspaceDb,
  input: { visitorId: string; body: string; conversationId?: string },
): Promise<PostMessageOutcome> {
  const visitor = await db
    .selectFrom("visitors")
    .select("id")
    .where("id", "=", input.visitorId)
    .forUpdate()
    .executeTakeFirst();
  if (!visitor) return { ok: false, reason: "visitor_not_found" };

  const { count } = await db
    .selectFrom("messages")
    .innerJoin("conversations", "conversations.id", "messages.conversation_id")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .where("conversations.visitor_id", "=", input.visitorId)
    .where("messages.sender", "=", "visitor")
    .where(
      "messages.created_at",
      ">",
      sql<Date>`clock_timestamp() - make_interval(secs => ${RATE_LIMIT_WINDOW_SECONDS})`,
    )
    .executeTakeFirstOrThrow();
  if (Number(count) >= RATE_LIMIT_MESSAGES)
    return { ok: false, reason: "rate_limited" };

  let conversation: { id: string; state: string } | undefined;
  if (input.conversationId) {
    conversation = await db
      .selectFrom("conversations")
      .select(["id", "state"])
      .where("id", "=", input.conversationId)
      .where("visitor_id", "=", input.visitorId)
      .forUpdate()
      .executeTakeFirst();
    if (!conversation) return { ok: false, reason: "not_found" };
  }

  let conversationId: string;
  let created = false;
  if (conversation && conversation.state !== "closed") {
    conversationId = conversation.id;
    await insertMessage(db, conversationId, "visitor", input.body);
    if (conversation.state === "ai_answering") {
      await handOff(db, conversationId);
    }
  } else {
    const row = await db
      .insertInto("conversations")
      .values({
        workspace_id: currentWorkspace,
        visitor_id: input.visitorId,
        created_at: tick,
        last_message_at: tick,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    conversationId = row.id;
    created = true;
    await insertMessage(db, conversationId, "visitor", input.body);
    await handOff(db, conversationId);
  }

  await db
    .updateTable("conversations")
    .set({ last_message_at: tick })
    .where("id", "=", conversationId)
    .execute();
  return { ok: true, conversationId, created };
}

/** AI answering → Waiting (forward only, guarded by the WHERE), with the handoff line and the Assistant's one line. */
async function handOff(db: WorkspaceDb, conversationId: string) {
  const updated = await db
    .updateTable("conversations")
    .set({ state: "waiting", handed_off_at: tick })
    .where("id", "=", conversationId)
    .where("state", "=", "ai_answering")
    .executeTakeFirst();
  if (Number(updated.numUpdatedRows) === 0) return;
  await insertMessage(db, conversationId, "system", COPY.handoffSystem);
  await insertMessage(db, conversationId, "assistant", COPY.handoffAssistant);
}

async function insertMessage(
  db: WorkspaceDb,
  conversationId: string,
  sender: "visitor" | "system" | "assistant",
  body: string,
) {
  await db
    .insertInto("messages")
    .values({
      workspace_id: currentWorkspace,
      conversation_id: conversationId,
      sender,
      body,
      created_at: tick,
    })
    .execute();
}
