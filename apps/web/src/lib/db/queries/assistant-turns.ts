import {
  type AssistantOutcome,
  CONTEXT_MESSAGES,
  type ConversationState,
  conversationState,
  type MessageIntent,
  type MessageSource,
  messageSender,
  type PromptMessage,
} from "@askdesk/core";
import { sql } from "kysely";
import { COPY } from "@/lib/widget/runtime/messages";
import type { WorkspaceDb } from "../with-workspace";
import { hasReadyDocuments } from "./passage-search";

// The Assistant's reads and writes for one turn (TECH-STACK §8 Flow B).
// Callers run inside withWorkspace(wid); queries also filter on `wid`.

// clock_timestamp(), not now(): rows written in one transaction keep their
// order (handoff line → Assistant line).
const tick = sql<Date>`clock_timestamp()`;
const currentWorkspace = sql<string>`current_setting('app.workspace_id', true)`;

/** Outcomes where the Assistant wrote a model-generated reply (PRD §6 Limits). */
const COUNTED_OUTCOMES: AssistantOutcome[] = [
  "answered",
  "small_talk",
  "declined",
];

export type TurnContext = {
  state: ConversationState;
  /** Last CONTEXT_MESSAGES messages, oldest first. */
  messages: PromptMessage[];
  /** The Conversation's newest message: a turn answers only that one. */
  latestMessageId: string | null;
  repliesToday: number;
  hasReadyDocuments: boolean;
};

/** Everything a turn needs before any model call; null if the Conversation is gone. */
export async function loadTurnContext(
  db: WorkspaceDb,
  workspaceId: string,
  conversationId: string,
): Promise<TurnContext | null> {
  const conversation = await db
    .selectFrom("conversations")
    .select("state")
    .where("id", "=", conversationId)
    .where("workspace_id", "=", workspaceId)
    .executeTakeFirst();
  if (!conversation) return null;

  const recent = await db
    .selectFrom("messages")
    .select(["id", "sender", "body"])
    .where("conversation_id", "=", conversationId)
    .where("workspace_id", "=", workspaceId)
    .orderBy("created_at", "desc")
    .orderBy("id", "desc")
    .limit(CONTEXT_MESSAGES)
    .execute();
  recent.reverse();
  const messages = recent.map((m) => ({
    sender: messageSender.parse(m.sender),
    body: m.body,
  }));

  return {
    state: conversationState.parse(conversation.state),
    messages,
    latestMessageId: recent.at(-1)?.id ?? null,
    repliesToday: await countRepliesToday(db, workspaceId),
    hasReadyDocuments: await hasReadyDocuments(db, workspaceId),
  };
}

/** Assistant replies since 00:00 UTC (the daily limit's window). */
export async function countRepliesToday(
  db: WorkspaceDb,
  workspaceId: string,
): Promise<number> {
  const { count } = await db
    .selectFrom("assistant_turns")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .where("workspace_id", "=", workspaceId)
    .where("outcome", "in", COUNTED_OUTCOMES)
    .where(
      "created_at",
      ">=",
      sql<Date>`date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'`,
    )
    .executeTakeFirstOrThrow();
  return Number(count);
}

export type TurnAction =
  | { kind: "reply"; body: string; sources?: MessageSource[] }
  | { kind: "handoff" };

export type TurnRecord = {
  visitorMessageId: string;
  intent: MessageIntent | null;
  language: string | null;
  outcome: AssistantOutcome;
  passageIds: string[];
  model: string | null;
  promptVersion: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  error: string | null;
};

export type CommitResult = {
  /** False when the Conversation left AI answering first; nothing was said. */
  spoke: boolean;
  replyMessageId: string | null;
};

/**
 * Writes a turn's messages and its `assistant_turns` row in one transaction.
 * The Assistant speaks only while the Conversation is still in AI answering
 * (re-checked under a row lock); otherwise the reply is dropped and the turn
 * is still recorded.
 */
export async function commitTurn(
  db: WorkspaceDb,
  input: { conversationId: string; action: TurnAction; record: TurnRecord },
): Promise<CommitResult> {
  const conversation = await db
    .selectFrom("conversations")
    .select("state")
    .where("id", "=", input.conversationId)
    .forUpdate()
    .executeTakeFirst();

  let replyMessageId: string | null = null;
  let spoke = false;
  if (conversation?.state === "ai_answering") {
    if (input.action.kind === "handoff") {
      replyMessageId = await handOff(db, input.conversationId);
    } else {
      replyMessageId = await insertMessage(db, input.conversationId, {
        sender: "assistant",
        body: input.action.body,
        sources: input.action.sources,
      });
      await touch(db, input.conversationId);
    }
    spoke = replyMessageId !== null;
  }

  const { record } = input;
  const error =
    record.error ??
    (conversation && !spoke
      ? `Dropped: Conversation is ${conversation.state}`
      : null);
  if (conversation) {
    await db
      .insertInto("assistant_turns")
      .values({
        workspace_id: currentWorkspace,
        conversation_id: input.conversationId,
        visitor_message_id: record.visitorMessageId,
        reply_message_id: replyMessageId,
        intent: record.intent,
        language: record.language,
        outcome: record.outcome,
        passage_ids: record.passageIds,
        model: record.model,
        prompt_version: record.promptVersion,
        input_tokens: record.inputTokens,
        output_tokens: record.outputTokens,
        latency_ms: record.latencyMs,
        error,
      })
      .execute();
  }
  return { spoke, replyMessageId };
}

/**
 * Handoff (PRD §5): AI answering → Waiting, forward only (guarded by the
 * WHERE), with the handoff line and the Assistant's one line. Returns the
 * Assistant line's id, or null when the Conversation already moved on.
 */
export async function handOff(
  db: WorkspaceDb,
  conversationId: string,
): Promise<string | null> {
  const updated = await db
    .updateTable("conversations")
    .set({ state: "waiting", handed_off_at: tick })
    .where("id", "=", conversationId)
    .where("state", "=", "ai_answering")
    .executeTakeFirst();
  if (Number(updated.numUpdatedRows) === 0) return null;
  await insertMessage(db, conversationId, {
    sender: "system",
    body: COPY.handoffSystem,
  });
  const id = await insertMessage(db, conversationId, {
    sender: "assistant",
    body: COPY.handoffAssistant,
  });
  await touch(db, conversationId);
  return id;
}

async function insertMessage(
  db: WorkspaceDb,
  conversationId: string,
  message: {
    sender: "system" | "assistant";
    body: string;
    sources?: MessageSource[];
  },
): Promise<string> {
  const row = await db
    .insertInto("messages")
    .values({
      workspace_id: currentWorkspace,
      conversation_id: conversationId,
      sender: message.sender,
      body: message.body,
      sources: message.sources ? JSON.stringify(message.sources) : null,
      created_at: tick,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return row.id;
}

async function touch(db: WorkspaceDb, conversationId: string) {
  await db
    .updateTable("conversations")
    .set({ last_message_at: tick })
    .where("id", "=", conversationId)
    .execute();
}
