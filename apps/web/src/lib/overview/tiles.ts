import type { OverviewMetrics } from "@/lib/db/queries/overview";
import type { PreviousWeek } from "@/lib/db/queries/overview-extras";
import { formatDuration } from "@/lib/inbox/format";
import { type Delta, durationDelta, shareDelta } from "./deltas";
import { formatShare } from "./metrics";

export type TileKey = "waiting" | "open" | "aiResolved" | "firstReply";

/** One Overview tile: `value` is "—" when there is no data to show. */
export type Tile = {
  key: TileKey;
  label: string;
  value: string;
  hint: string;
  /** Change vs the previous 7 days, when both weeks have data. */
  delta?: Delta;
};

export const NO_DATA = "—";

/** The four Overview tiles. A Workspace with no Conversations shows "—" everywhere. */
export function overviewTiles(m: OverviewMetrics, prev?: PreviousWeek): Tile[] {
  const fresh = m.totalConversations === 0;
  const none = "No Conversations yet.";
  return [
    {
      key: "waiting",
      label: "Waiting now",
      value: fresh ? NO_DATA : String(m.waitingNow),
      hint: fresh
        ? none
        : m.waitingNow === 0
          ? "Nobody is waiting for a Teammate."
          : "Waiting for a Teammate. Open the queue.",
    },
    {
      key: "open",
      label: "Open Conversations",
      value: fresh ? NO_DATA : String(m.openNow),
      hint: fresh ? none : "With the Assistant or a Teammate.",
    },
    {
      key: "aiResolved",
      label: "AI-resolved (7 days)",
      value:
        m.aiResolvedShare === null ? NO_DATA : formatShare(m.aiResolvedShare),
      hint:
        m.aiResolvedShare === null
          ? "No Conversations closed in the last 7 days."
          : `Of ${m.closedLast7d} closed with no Teammate reply.`,
      delta: prev && shareDelta(m.aiResolvedShare, prev.aiResolvedShare),
    },
    {
      key: "firstReply",
      label: "Median first reply (7 days)",
      value:
        m.medianFirstReplySeconds === null
          ? NO_DATA
          : formatDuration(m.medianFirstReplySeconds),
      hint:
        m.medianFirstReplySeconds === null
          ? "No Handoffs answered in the last 7 days."
          : `From Handoff to Teammate reply, ${m.firstRepliesLast7d} Conversations.`,
      delta:
        prev &&
        durationDelta(m.medianFirstReplySeconds, prev.medianFirstReplySeconds),
    },
  ];
}
