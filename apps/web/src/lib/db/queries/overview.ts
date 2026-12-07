import { sql } from "kysely";
import { aiResolvedShare, median } from "@/lib/overview/metrics";
import type { WorkspaceDb } from "../with-workspace";

export type OverviewMetrics = {
  /** Every Conversation the Workspace has ever had; 0 means a brand-new Workspace. */
  totalConversations: number;
  waitingNow: number;
  openNow: number;
  /** Closed in the last 7 days; 0 means the AI-resolved tile has no data. */
  closedLast7d: number;
  aiResolvedShare: number | null;
  /** Handed off in the last 7 days and answered by a Teammate. */
  firstRepliesLast7d: number;
  medianFirstReplySeconds: number | null;
};

const WEEK = sql<Date>`now() - interval '7 days'`;

export async function getOverviewMetrics(
  db: WorkspaceDb,
): Promise<OverviewMetrics> {
  const counts = await db
    .selectFrom("conversations as c")
    .select((eb) => [
      eb.fn.countAll<string>().as("total"),
      eb.fn
        .countAll<string>()
        .filterWhere("c.state", "=", "waiting")
        .as("waiting"),
      eb.fn
        .countAll<string>()
        .filterWhere("c.state", "in", ["ai_answering", "human"])
        .as("open"),
      eb.fn
        .countAll<string>()
        .filterWhere((w) =>
          w.and([w("c.state", "=", "closed"), w("c.closed_at", ">=", WEEK)]),
        )
        .as("closed"),
      eb.fn
        .countAll<string>()
        .filterWhere((w) =>
          w.and([
            w("c.state", "=", "closed"),
            w("c.closed_at", ">=", WEEK),
            w.not(
              w.exists(
                w
                  .selectFrom("messages as m")
                  .select(sql`1`.as("one"))
                  .whereRef("m.conversation_id", "=", "c.id")
                  .whereRef("m.workspace_id", "=", "c.workspace_id")
                  .where("m.sender", "=", "teammate"),
              ),
            ),
          ]),
        )
        .as("ai_resolved"),
    ])
    .executeTakeFirstOrThrow();

  // Seconds from Handoff to the first Teammate message, per Conversation.
  const firstReplies = await db
    .selectFrom("conversations as c")
    .innerJoin(
      (eb) =>
        eb
          .selectFrom("messages")
          .select([
            "conversation_id",
            "workspace_id",
            (m) => m.fn.min("created_at").as("first_reply_at"),
          ])
          .where("sender", "=", "teammate")
          .groupBy(["conversation_id", "workspace_id"])
          .as("r"),
      (j) =>
        j
          .onRef("r.conversation_id", "=", "c.id")
          .onRef("r.workspace_id", "=", "c.workspace_id"),
    )
    .select(
      sql<number>`extract(epoch from (r.first_reply_at - c.handed_off_at))::float8`.as(
        "seconds",
      ),
    )
    .where("c.handed_off_at", ">=", WEEK)
    .whereRef("r.first_reply_at", ">=", "c.handed_off_at")
    .execute();

  const closed = Number(counts.closed);
  const seconds = firstReplies.map((r) => Number(r.seconds));
  return {
    totalConversations: Number(counts.total),
    waitingNow: Number(counts.waiting),
    openNow: Number(counts.open),
    closedLast7d: closed,
    aiResolvedShare: aiResolvedShare(closed, Number(counts.ai_resolved)),
    firstRepliesLast7d: seconds.length,
    medianFirstReplySeconds: median(seconds),
  };
}
