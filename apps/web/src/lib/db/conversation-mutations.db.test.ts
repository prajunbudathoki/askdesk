import type { DB } from "@db/types";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import {
  closeConversation,
  replyAsTeammate,
} from "./queries/conversation-mutations";
import { getConversation } from "./queries/inbox";
import { withWorkspace } from "./with-workspace";

let system: Kysely<DB>;
const created: string[] = [];
const alex = { id: "teammate-alex", name: "Alex" };
const sam = { id: "teammate-sam", name: "Sam" };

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

const load = (workspaceId: string, id: string) =>
  withWorkspace(workspaceId, (db) => getConversation(db, id));

describe("replyAsTeammate", () => {
  it.each(["ai_answering", "waiting"] as const)(
    "moves %s to human, sets the Handling Teammate and writes one takeover line",
    async (state) => {
      const f = await fixture(state);
      const result = await withWorkspace(f.workspaceId, (db) =>
        replyAsTeammate(db, {
          conversationId: f.conversationId,
          teammate: alex,
          body: "Hi!",
        }),
      );
      expect(result).toEqual({ ok: true, changed: true });
      const c = await load(f.workspaceId, f.conversationId);
      expect(c?.state).toBe("human");
      expect(c?.handlingTeammateId).toBe(alex.id);
      expect(c?.messages.map((m) => [m.sender, m.body])).toEqual([
        ["visitor", "Hello?"],
        ["system", "Alex took over"],
        ["teammate", "Hi!"],
      ]);
    },
  );

  it("keeps the first Handling Teammate when another replies later", async () => {
    const f = await fixture("waiting");
    await withWorkspace(f.workspaceId, (db) =>
      replyAsTeammate(db, {
        conversationId: f.conversationId,
        teammate: alex,
        body: "1",
      }),
    );
    const second = await withWorkspace(f.workspaceId, (db) =>
      replyAsTeammate(db, {
        conversationId: f.conversationId,
        teammate: sam,
        body: "2",
      }),
    );
    expect(second).toEqual({ ok: true, changed: false });
    const c = await load(f.workspaceId, f.conversationId);
    expect(c?.handlingTeammateId).toBe(alex.id);
    expect(c?.messages.filter((m) => m.sender === "system")).toHaveLength(1);
  });

  it("handles near-simultaneous replies: one takeover, both messages saved", async () => {
    const f = await fixture("waiting");
    const results = await Promise.all(
      [alex, sam].map((teammate) =>
        withWorkspace(f.workspaceId, (db) =>
          replyAsTeammate(db, {
            conversationId: f.conversationId,
            teammate,
            body: teammate.name,
          }),
        ),
      ),
    );
    expect(results.filter((r) => r.ok && r.changed)).toHaveLength(1);
    const c = await load(f.workspaceId, f.conversationId);
    expect(c?.state).toBe("human");
    expect([alex.id, sam.id]).toContain(c?.handlingTeammateId);
    expect(c?.messages.filter((m) => m.sender === "system")).toHaveLength(1);
    expect(c?.messages.filter((m) => m.sender === "teammate")).toHaveLength(2);
  });

  it("rejects a reply to a Closed Conversation and writes nothing", async () => {
    const f = await fixture("closed");
    const result = await withWorkspace(f.workspaceId, (db) =>
      replyAsTeammate(db, {
        conversationId: f.conversationId,
        teammate: alex,
        body: "late",
      }),
    );
    expect(result).toEqual({ ok: false, reason: "closed" });
    const c = await load(f.workspaceId, f.conversationId);
    expect(c?.state).toBe("closed");
    expect(c?.messages).toHaveLength(1);
  });

  it("returns not_found for another Workspace's Conversation", async () => {
    const mine = await fixture("waiting");
    const theirs = await fixture("waiting");
    const result = await withWorkspace(mine.workspaceId, (db) =>
      replyAsTeammate(db, {
        conversationId: theirs.conversationId,
        teammate: alex,
        body: "x",
      }),
    );
    expect(result).toEqual({ ok: false, reason: "not_found" });
    expect(await load(mine.workspaceId, theirs.conversationId)).toBeNull();
    const untouched = await load(theirs.workspaceId, theirs.conversationId);
    expect(untouched?.state).toBe("waiting");
    expect(untouched?.messages).toHaveLength(1);
  });
});

describe("closeConversation", () => {
  it.each(["ai_answering", "waiting", "human"] as const)(
    "closes from %s",
    async (state) => {
      const f = await fixture(state);
      if (state === "human") {
        await system
          .updateTable("conversations")
          .set({
            handling_teammate_id: alex.id,
            handling_teammate_name: alex.name,
          })
          .where("id", "=", f.conversationId)
          .execute();
      }
      const result = await withWorkspace(f.workspaceId, (db) =>
        closeConversation(db, {
          conversationId: f.conversationId,
          teammate: alex,
        }),
      );
      expect(result).toEqual({ ok: true, changed: true });
      const c = await load(f.workspaceId, f.conversationId);
      expect(c?.state).toBe("closed");
      expect(c?.closedAt).toBeInstanceOf(Date);
      expect(c?.messages.at(-1)).toMatchObject({
        sender: "system",
        body: "Closed by Alex",
      });
    },
  );

  it("is a no-op on an already Closed Conversation", async () => {
    const f = await fixture("closed");
    const result = await withWorkspace(f.workspaceId, (db) =>
      closeConversation(db, {
        conversationId: f.conversationId,
        teammate: alex,
      }),
    );
    expect(result).toEqual({ ok: true, changed: false });
    const c = await load(f.workspaceId, f.conversationId);
    expect(c?.messages).toHaveLength(1);
  });

  it("returns not_found for a forged id", async () => {
    const mine = await fixture("waiting");
    const theirs = await fixture("waiting");
    const result = await withWorkspace(mine.workspaceId, (db) =>
      closeConversation(db, {
        conversationId: theirs.conversationId,
        teammate: alex,
      }),
    );
    expect(result).toEqual({ ok: false, reason: "not_found" });
  });
});
