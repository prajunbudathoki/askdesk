import { canMoveTo, conversationState } from "@askdesk/core";
import { sql } from "kysely";
import type { WorkspaceDb } from "../with-workspace";

export type TeammateRef = { id: string; name: string };

export type MutationOutcome =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "not_found" | "closed" };

// clock_timestamp(), not now(): rows written in one transaction keep their
// order (takeover line before the reply that caused it).
const tick = sql<Date>`clock_timestamp()`;

/** Locks and reads the Conversation's state; null when missing or another Workspace's. */
async function lockConversation(db: WorkspaceDb, conversationId: string) {
  const row = await db
    .selectFrom("conversations")
    .select(["id", "state", "handling_teammate_id"])
    .where("id", "=", conversationId)
    .forUpdate()
    .executeTakeFirst();
  return row ? { ...row, state: conversationState.parse(row.state) } : null;
}

/**
 * Saves a Teammate reply (PRD §5: any Teammate reply moves to Human).
 *
 * The row lock serializes near-simultaneous replies: the first one moves the
 * Conversation to Human, becomes Handling Teammate and writes the takeover
 * line; later ones just add their message. The state update is also guarded
 * by its own WHERE, so it can never move a Conversation backwards.
 */
export async function replyAsTeammate(
  db: WorkspaceDb,
  input: { conversationId: string; teammate: TeammateRef; body: string },
): Promise<MutationOutcome> {
  const conversation = await lockConversation(db, input.conversationId);
  if (!conversation) return { ok: false, reason: "not_found" };
  if (conversation.state === "closed") return { ok: false, reason: "closed" };

  let tookOver = false;
  if (canMoveTo(conversation.state, "human")) {
    const updated = await db
      .updateTable("conversations")
      .set({
        state: "human",
        handling_teammate_id: input.teammate.id,
        handling_teammate_name: input.teammate.name,
      })
      .where("id", "=", input.conversationId)
      .where("state", "in", ["ai_answering", "waiting"])
      .where("handling_teammate_id", "is", null)
      .executeTakeFirst();
    tookOver = Number(updated.numUpdatedRows) > 0;
    if (tookOver) {
      await db
        .insertInto("messages")
        .values({
          workspace_id: sql<string>`current_setting('app.workspace_id', true)`,
          conversation_id: input.conversationId,
          sender: "system",
          body: `${input.teammate.name} took over`,
          created_at: tick,
        })
        .execute();
    }
  }

  await db
    .insertInto("messages")
    .values({
      workspace_id: sql<string>`current_setting('app.workspace_id', true)`,
      conversation_id: input.conversationId,
      sender: "teammate",
      teammate_id: input.teammate.id,
      teammate_name: input.teammate.name,
      body: input.body,
      created_at: tick,
    })
    .execute();

  await db
    .updateTable("conversations")
    .set({ last_message_at: tick })
    .where("id", "=", input.conversationId)
    .execute();

  return { ok: true, changed: tookOver };
}

/** Closes a Conversation from any open state. Closing a Closed one is a no-op. */
export async function closeConversation(
  db: WorkspaceDb,
  input: { conversationId: string; teammate: TeammateRef },
): Promise<MutationOutcome> {
  const conversation = await lockConversation(db, input.conversationId);
  if (!conversation) return { ok: false, reason: "not_found" };
  if (!canMoveTo(conversation.state, "closed")) {
    return { ok: true, changed: false };
  }

  const updated = await db
    .updateTable("conversations")
    .set({ state: "closed", closed_at: tick, last_message_at: tick })
    .where("id", "=", input.conversationId)
    .where("state", "<>", "closed")
    .executeTakeFirst();
  if (Number(updated.numUpdatedRows) === 0) return { ok: true, changed: false };

  await db
    .insertInto("messages")
    .values({
      workspace_id: sql<string>`current_setting('app.workspace_id', true)`,
      conversation_id: input.conversationId,
      sender: "system",
      body: `Closed by ${input.teammate.name}`,
      created_at: tick,
    })
    .execute();
  return { ok: true, changed: true };
}
