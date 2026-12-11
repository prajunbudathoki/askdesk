import type { DB } from "@db/types";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import { RATE_LIMIT_MESSAGES } from "../widget/runtime/messages";
import {
  getEmbedWorkspace,
  listVisitorConversations,
  postVisitorMessage,
  upsertVisitor,
} from "./queries/widget-visitor";
import { withWorkspace } from "./with-workspace";

let system: Kysely<DB>;
const created: string[] = [];

beforeAll(() => {
  system = rawDb(process.env.SYSTEM_DATABASE_URL);
});
afterAll(async () => {
  await Promise.all(created.map((id) => dropFixture(system, id)));
  await system.destroy();
});

async function fixture(state: Parameters<typeof createFixture>[1]) {
  const f = await createFixture(system, state);
  created.push(f.workspaceId);
  return f;
}

const post = (
  workspaceId: string,
  input: Parameters<typeof postVisitorMessage>[1],
) => withWorkspace(workspaceId, (db) => postVisitorMessage(db, input));

const list = (workspaceId: string, visitorId: string) =>
  withWorkspace(workspaceId, (db) => listVisitorConversations(db, visitorId));

async function conversationRow(id: string) {
  return system
    .selectFrom("conversations")
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirstOrThrow();
}

describe("postVisitorMessage", () => {
  it("starts a Conversation in AI answering and asks for an Assistant turn", async () => {
    const f = await fixture("closed");
    const result = await post(f.workspaceId, {
      visitorId: f.visitorId,
      body: "How do I export?",
    });
    expect(result).toMatchObject({
      ok: true,
      created: true,
      assistantTurn: true,
    });
    if (!result.ok) return;

    const row = await conversationRow(result.conversationId);
    expect(row.state).toBe("ai_answering");
    expect(row.handed_off_at).toBeNull();
    expect(row.visitor_id).toBe(f.visitorId);

    const [latest] = await list(f.workspaceId, f.visitorId);
    expect(latest.id).toBe(result.conversationId);
    expect(latest.state).toBe("ai_answering");
    expect(latest.messages.map((m) => [m.id, m.sender, m.body])).toEqual([
      [result.messageId, "visitor", "How do I export?"],
    ]);
  });

  it("appends to an open Conversation without changing its state", async () => {
    for (const state of ["waiting", "human"] as const) {
      const f = await fixture(state);
      const result = await post(f.workspaceId, {
        visitorId: f.visitorId,
        body: "One more thing",
        conversationId: f.conversationId,
      });
      expect(result).toMatchObject({
        ok: true,
        conversationId: f.conversationId,
        created: false,
        assistantTurn: false,
      });
      expect((await conversationRow(f.conversationId)).state).toBe(state);
      const [c] = await list(f.workspaceId, f.visitorId);
      expect(c.messages.map((m) => m.body)).toEqual([
        "Hello?",
        "One more thing",
      ]);
    }
  });

  it("starts a new Conversation instead of reopening a Closed one", async () => {
    const f = await fixture("closed");
    const result = await post(f.workspaceId, {
      visitorId: f.visitorId,
      body: "Back again",
      conversationId: f.conversationId,
    });
    expect(result).toMatchObject({ ok: true, created: true });
    if (!result.ok) return;
    expect(result.conversationId).not.toBe(f.conversationId);
    expect((await conversationRow(f.conversationId)).state).toBe("closed");
    const conversations = await list(f.workspaceId, f.visitorId);
    expect(conversations.map((c) => c.id)).toEqual([
      result.conversationId,
      f.conversationId,
    ]);
  });

  it("rejects the 11th message in a minute", async () => {
    const f = await fixture("waiting");
    // The fixture's "Hello?" is the first; add 8 more, then send the 10th.
    await system
      .insertInto("messages")
      .values(
        Array.from({ length: RATE_LIMIT_MESSAGES - 2 }, (_, i) => ({
          workspace_id: f.workspaceId,
          conversation_id: f.conversationId,
          sender: "visitor",
          body: `m${i}`,
        })),
      )
      .execute();
    const tenth = await post(f.workspaceId, {
      visitorId: f.visitorId,
      body: "tenth",
      conversationId: f.conversationId,
    });
    expect(tenth.ok).toBe(true);
    const blocked = await post(f.workspaceId, {
      visitorId: f.visitorId,
      body: "one too many",
      conversationId: f.conversationId,
    });
    expect(blocked).toEqual({ ok: false, reason: "rate_limited" });
    const [c] = await list(f.workspaceId, f.visitorId);
    expect(c.messages).toHaveLength(RATE_LIMIT_MESSAGES);
  });

  it("can't append to another Visitor's Conversation", async () => {
    const f = await fixture("waiting");
    const other = await withWorkspace(f.workspaceId, (db) =>
      upsertVisitor(db, null, { pageUrl: null, browser: null, os: null }),
    );
    const result = await post(f.workspaceId, {
      visitorId: other,
      body: "sneaky",
      conversationId: f.conversationId,
    });
    expect(result).toEqual({ ok: false, reason: "not_found" });
    const [c] = await list(f.workspaceId, f.visitorId);
    expect(c.messages).toHaveLength(1);
  });

  it("can't reach another Workspace's Visitor or Conversation", async () => {
    const mine = await fixture("waiting");
    const theirs = await fixture("waiting");
    expect(
      await post(mine.workspaceId, {
        visitorId: theirs.visitorId,
        body: "x",
        conversationId: theirs.conversationId,
      }),
    ).toEqual({ ok: false, reason: "visitor_not_found" });
    expect(
      await post(mine.workspaceId, {
        visitorId: mine.visitorId,
        body: "x",
        conversationId: theirs.conversationId,
      }),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(await list(mine.workspaceId, theirs.visitorId)).toEqual([]);
    const [c] = await list(theirs.workspaceId, theirs.visitorId);
    expect(c.messages).toHaveLength(1);
  });
});

describe("Visitor view", () => {
  it("shows Teammates by first name and never exposes ids", async () => {
    const f = await fixture("human");
    await system
      .insertInto("messages")
      .values([
        {
          workspace_id: f.workspaceId,
          conversation_id: f.conversationId,
          sender: "system",
          body: "Alex Kim took over",
          // Explicit times: rows inserted together share now(), so order
          // would fall back to random ids.
          created_at: new Date(Date.now() + 1_000),
        },
        {
          workspace_id: f.workspaceId,
          conversation_id: f.conversationId,
          sender: "teammate",
          teammate_id: "teammate-secret-id",
          teammate_name: "Alex Kim",
          body: "Hi!",
          created_at: new Date(Date.now() + 2_000),
        },
      ])
      .execute();
    const [c] = await list(f.workspaceId, f.visitorId);
    const json = JSON.stringify(c);
    expect(json).not.toContain("teammate-secret-id");
    expect(json).not.toContain("Kim");
    expect(c.messages.at(-1)).toMatchObject({
      sender: "teammate",
      name: "Alex",
    });
  });
});

describe("upsertVisitor and getEmbedWorkspace", () => {
  it("refreshes a known Visitor and creates one for an unknown id", async () => {
    const f = await fixture("waiting");
    const same = await withWorkspace(f.workspaceId, (db) =>
      upsertVisitor(db, f.visitorId, {
        pageUrl: "https://example.com/pricing",
        browser: "Chrome 131",
        os: "macOS",
      }),
    );
    expect(same).toBe(f.visitorId);
    const row = await system
      .selectFrom("visitors")
      .selectAll()
      .where("id", "=", f.visitorId)
      .executeTakeFirstOrThrow();
    expect(row).toMatchObject({
      last_page_url: "https://example.com/pricing",
      browser: "Chrome 131",
      os: "macOS",
    });

    const other = await fixture("waiting");
    const fresh = await withWorkspace(f.workspaceId, (db) =>
      upsertVisitor(db, other.visitorId, {
        pageUrl: null,
        browser: null,
        os: null,
      }),
    );
    expect(fresh).not.toBe(other.visitorId);
  });

  it("reads only the Workspace in scope", async () => {
    const f = await fixture("waiting");
    const found = await withWorkspace(f.workspaceId, getEmbedWorkspace);
    expect(found?.settings.assistantName).toBe("Assistant");
    expect(found?.domains).toEqual([]);
    expect(await withWorkspace("rls-test-missing", getEmbedWorkspace)).toBe(
      null,
    );
  });
});
