import { randomUUID } from "node:crypto";
import type { DB } from "@db/types";
import { Pool } from "@neondatabase/serverless";
import { Kysely, PostgresDialect, type PostgresPool } from "kysely";

/** DB tests only: a raw Kysely handle for `url` (no Workspace setting). */
export function rawDb(url: string | undefined) {
  if (!url) throw new Error("Database URL missing for DB tests");
  const pool = new Pool({ connectionString: url });
  return new Kysely<DB>({
    dialect: new PostgresDialect({ pool: pool as unknown as PostgresPool }),
  });
}

export type Fixture = {
  workspaceId: string;
  visitorId: string;
  conversationId: string;
  messageId: string;
};

/**
 * Creates a throwaway Workspace with one Visitor, Conversation and message,
 * as askdesk_system (bypasses RLS). Ids are prefixed so cleanup can't touch
 * real or seeded data.
 */
export async function createFixture(
  system: Kysely<DB>,
  state: "ai_answering" | "waiting" | "human" | "closed" = "waiting",
): Promise<Fixture> {
  const workspaceId = `rls-test-${randomUUID()}`;
  await system
    .insertInto("workspaces")
    .values({ id: workspaceId, name: "RLS test" })
    .execute();
  const visitor = await system
    .insertInto("visitors")
    .values({ workspace_id: workspaceId })
    .returning("id")
    .executeTakeFirstOrThrow();
  const conversation = await system
    .insertInto("conversations")
    .values({
      workspace_id: workspaceId,
      visitor_id: visitor.id,
      state,
      handed_off_at: state === "ai_answering" ? null : new Date(),
      closed_at: state === "closed" ? new Date() : null,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  const message = await system
    .insertInto("messages")
    .values({
      workspace_id: workspaceId,
      conversation_id: conversation.id,
      sender: "visitor",
      body: "Hello?",
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return {
    workspaceId,
    visitorId: visitor.id,
    conversationId: conversation.id,
    messageId: message.id,
  };
}

export async function dropFixture(system: Kysely<DB>, workspaceId: string) {
  if (!workspaceId.startsWith("rls-test-")) throw new Error("refusing");
  await system.deleteFrom("workspaces").where("id", "=", workspaceId).execute();
}
