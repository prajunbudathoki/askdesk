import { sql } from "kysely";
import { aiResolvedShare, median } from "@/lib/overview/metrics";
import type { WorkspaceDb } from "../with-workspace";

export type PreviousWeek = {
  aiResolvedShare: number | null;
  medianFirstReplySeconds: number | null;
};

export type AssistantFeedback = { up: number; down: number };

/** The 7 days before the last 7 (days 7–14 ago), for week-over-week change. */
export async function getPreviousWeek(db: WorkspaceDb): Promise<PreviousWeek> {
  const from = sql<Date>`now() - interval '14 days'`;
  const to = sql<Date>`now() - interval '7 days'`;

  const closed = await db
    .selectFrom("conversations as c")
    .select((eb) => [
      eb.fn.countAll<string>().as("closed"),
      eb.fn
        .countAll<string>()
        .filterWhere(
          eb.not(
            eb.exists(
              eb
                .selectFrom("messages as m")
                .select(sql`1`.as("one"))
                .whereRef("m.conversation_id", "=", "c.id")
                .whereRef("m.workspace_id", "=", "c.workspace_id")
                .where("m.sender", "=", "teammate"),
            ),
          ),
        )
        .as("ai"),
    ])
    .where("c.state", "=", "closed")
    .where("c.closed_at", ">=", from)
    .where("c.closed_at", "<", to)
    .executeTakeFirstOrThrow();

  const replies = await db
    .selectFrom("conversations as c")
    .innerJoinLateral(
      (eb) =>
        eb
          .selectFrom("messages as m")
          .select((m) => m.fn.min("m.created_at").as("first_reply_at"))
          .whereRef("m.conversation_id", "=", "c.id")
          .whereRef("m.workspace_id", "=", "c.workspace_id")
          .whereRef("m.created_at", ">=", "c.handed_off_at")
          .where("m.sender", "=", "teammate")
          .as("r"),
      (j) => j.onTrue(),
    )
    .select(
      sql<number>`extract(epoch from (r.first_reply_at - c.handed_off_at))::float8`.as(
        "seconds",
      ),
    )
    .where("c.handed_off_at", ">=", from)
    .where("c.handed_off_at", "<", to)
    .where(sql<boolean>`r.first_reply_at is not null`)
    .execute();

  return {
    aiResolvedShare: aiResolvedShare(Number(closed.closed), Number(closed.ai)),
    medianFirstReplySeconds: median(replies.map((r) => Number(r.seconds))),
  };
}

/** 👍/👎 on Assistant replies in the last 7 days. */
export async function getAssistantFeedback(
  db: WorkspaceDb,
): Promise<AssistantFeedback> {
  const row = await db
    .selectFrom("messages")
    .select((eb) => [
      eb.fn.countAll<string>().filterWhere("rating", "=", "up").as("up"),
      eb.fn.countAll<string>().filterWhere("rating", "=", "down").as("down"),
    ])
    .where("sender", "=", "assistant")
    .where("created_at", ">=", sql<Date>`now() - interval '7 days'`)
    .executeTakeFirstOrThrow();
  return { up: Number(row.up), down: Number(row.down) };
}
