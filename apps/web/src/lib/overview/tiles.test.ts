import { describe, expect, it } from "vitest";
import type { OverviewMetrics } from "@/lib/db/queries/overview";
import { NO_DATA, overviewTiles } from "./tiles";

const base: OverviewMetrics = {
  totalConversations: 10,
  waitingNow: 2,
  openNow: 5,
  closedLast7d: 4,
  aiResolvedShare: 0.75,
  firstRepliesLast7d: 3,
  medianFirstReplySeconds: 252,
};
const values = (m: OverviewMetrics) => overviewTiles(m).map((t) => t.value);

describe("overviewTiles", () => {
  it("formats real data", () => {
    expect(values(base)).toEqual(["2", "5", "75%", "4m 12s"]);
  });
  it("shows a dash on every tile for a Workspace with no Conversations", () => {
    expect(
      values({
        ...base,
        totalConversations: 0,
        waitingNow: 0,
        openNow: 0,
        closedLast7d: 0,
        aiResolvedShare: null,
        firstRepliesLast7d: 0,
        medianFirstReplySeconds: null,
      }),
    ).toEqual([NO_DATA, NO_DATA, NO_DATA, NO_DATA]);
  });
  it("keeps real zero counts once Conversations exist", () => {
    const t = overviewTiles({ ...base, waitingNow: 0, openNow: 0 });
    expect(t[0]?.value).toBe("0");
    expect(t[1]?.value).toBe("0");
  });
  it("dashes the 7-day tiles alone when they have no data", () => {
    const t = overviewTiles({
      ...base,
      aiResolvedShare: null,
      medianFirstReplySeconds: null,
    });
    expect(t.map((x) => x.value)).toEqual(["2", "5", NO_DATA, NO_DATA]);
    expect(t[2]?.hint).toBe("No Conversations closed in the last 7 days.");
  });
});
