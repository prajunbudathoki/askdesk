import type { DB } from "@db/types";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import {
  closeConversation,
  replyAsTeammate,
} from "./queries/conversation-mutations";
import { getOverviewMetrics } from "./queries/overview";
import { withWorkspace } from "./with-workspace";

let system: Kysely<DB>;
let workspaceId = "";

beforeAll(() => {
  system = rawDb(process.env.SYSTEM_DATABASE_URL);
});
afterAll(async () => {
  if (workspaceId) await dropFixture(system, workspaceId);
  await system.destroy();
});

it("computes the four metrics from real rows", async () => {
  const f = await createFixture(system, "waiting");
  workspaceId = f.workspaceId;
  const empty = await withWorkspace(workspaceId, getOverviewMetrics);
  expect(empty).toMatchObject({
    waitingNow: 1,
    openNow: 0,
    closedLast7d: 0,
    aiResolvedShare: null,
    medianFirstReplySeconds: null,
  });

  // Same Workspace: a second Visitor's AI-resolved Conversation.
  const visitor = await system
    .insertInto("visitors")
    .values({ workspace_id: workspaceId })
    .returning("id")
    .executeTakeFirstOrThrow();
  const aiOnly = await system
    .insertInto("conversations")
    .values({ workspace_id: workspaceId, visitor_id: visitor.id })
    .returning("id")
    .executeTakeFirstOrThrow();

  const teammate = { id: "teammate-alex", name: "Alex" };
  await withWorkspace(workspaceId, async (db) => {
    await replyAsTeammate(db, {
      conversationId: f.conversationId,
      teammate,
      body: "Hi",
    });
    await closeConversation(db, { conversationId: f.conversationId, teammate });
    await closeConversation(db, { conversationId: aiOnly.id, teammate });
  });

  const m = await withWorkspace(workspaceId, getOverviewMetrics);
  expect(m.waitingNow).toBe(0);
  expect(m.openNow).toBe(0);
  expect(m.closedLast7d).toBe(2);
  expect(m.aiResolvedShare).toBe(0.5);
  expect(m.firstRepliesLast7d).toBe(1);
  expect(m.medianFirstReplySeconds).toBeGreaterThanOrEqual(0);
});
