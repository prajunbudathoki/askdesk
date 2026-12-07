import type { DB } from "@db/types";
import type { Kysely } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFixture,
  dropFixture,
  type Fixture,
  rawDb,
} from "../../../test/db-helpers";
import { withWorkspace } from "./with-workspace";

let system: Kysely<DB>;
let app: Kysely<DB>;
let a: Fixture;
let b: Fixture;

beforeAll(async () => {
  system = rawDb(process.env.SYSTEM_DATABASE_URL);
  app = rawDb(process.env.DATABASE_URL);
  a = await createFixture(system);
  b = await createFixture(system);
});

afterAll(async () => {
  await Promise.all(
    [a, b].filter(Boolean).map((f) => dropFixture(system, f.workspaceId)),
  );
  await Promise.all([system.destroy(), app.destroy()]);
});

const tenantTables = ["visitors", "conversations", "messages"] as const;

/** Row id of fixture `f` in `table`. */
function idIn(f: Fixture, table: (typeof tenantTables)[number]) {
  return {
    visitors: f.visitorId,
    conversations: f.conversationId,
    messages: f.messageId,
  }[table];
}

describe("scoped to Workspace A", () => {
  it("reads only A's workspace row", async () => {
    const rows = await withWorkspace(a.workspaceId, (db) =>
      db.selectFrom("workspaces").select("id").execute(),
    );
    expect(rows.map((r) => r.id)).toEqual([a.workspaceId]);
  });

  it("cannot update or insert another Workspace's workspace row", async () => {
    const updated = await withWorkspace(a.workspaceId, (db) =>
      db
        .updateTable("workspaces")
        .set({ name: "pwned" })
        .where("id", "=", b.workspaceId)
        .executeTakeFirst(),
    );
    expect(Number(updated.numUpdatedRows)).toBe(0);
    await expect(
      withWorkspace(a.workspaceId, (db) =>
        db
          .insertInto("workspaces")
          .values({ id: "rls-test-other", name: "x" })
          .execute(),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot delete workspace rows at all (no grant)", async () => {
    await expect(
      withWorkspace(a.workspaceId, (db) =>
        db.deleteFrom("workspaces").where("id", "=", a.workspaceId).execute(),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  for (const table of tenantTables) {
    describe(table, () => {
      it("sees its own rows and none of B's", async () => {
        const rows = await withWorkspace(a.workspaceId, (db) =>
          db.selectFrom(table).select(["id", "workspace_id"]).execute(),
        );
        expect(rows.map((r) => r.id)).toContain(idIn(a, table));
        expect(rows.every((r) => r.workspace_id === a.workspaceId)).toBe(true);
        const byId = await withWorkspace(a.workspaceId, (db) =>
          db
            .selectFrom(table)
            .select("id")
            .where("id", "=", idIn(b, table))
            .execute(),
        );
        expect(byId).toEqual([]);
      });

      it("cannot update B's rows", async () => {
        const result = await withWorkspace(a.workspaceId, (db) =>
          db
            .updateTable(table)
            .set({ workspace_id: a.workspaceId })
            .where("id", "=", idIn(b, table))
            .executeTakeFirst(),
        );
        expect(Number(result.numUpdatedRows)).toBe(0);
      });

      it("cannot delete B's rows", async () => {
        const result = await withWorkspace(a.workspaceId, (db) =>
          db
            .deleteFrom(table)
            .where("id", "=", idIn(b, table))
            .executeTakeFirst(),
        );
        expect(Number(result.numDeletedRows)).toBe(0);
        const still = await system
          .selectFrom(table)
          .select("id")
          .where("id", "=", idIn(b, table))
          .execute();
        expect(still).toHaveLength(1);
      });

      it("cannot insert rows into B", async () => {
        const values = {
          visitors: { workspace_id: b.workspaceId },
          conversations: {
            workspace_id: b.workspaceId,
            visitor_id: b.visitorId,
          },
          messages: {
            workspace_id: b.workspaceId,
            conversation_id: b.conversationId,
            sender: "visitor",
            body: "injected",
          },
        }[table];
        await expect(
          withWorkspace(a.workspaceId, (db) =>
            db
              .insertInto(table)
              // biome-ignore lint/suspicious/noExplicitAny: one insert per table shape
              .values(values as any)
              .execute(),
          ),
        ).rejects.toThrow(/row-level security/);
      });
    });
  }

  it("cannot attach A's message to B's conversation", async () => {
    await expect(
      withWorkspace(a.workspaceId, (db) =>
        db
          .insertInto("messages")
          .values({
            workspace_id: a.workspaceId,
            conversation_id: b.conversationId,
            sender: "visitor",
            body: "cross",
          })
          .execute(),
      ),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("unscoped askdesk_app connection", () => {
  for (const table of ["workspaces", ...tenantTables] as const) {
    it(`sees no ${table}`, async () => {
      const rows = await app.selectFrom(table).select("id").execute();
      expect(rows).toEqual([]);
    });
  }

  it("cannot insert without a Workspace setting", async () => {
    await expect(
      app
        .insertInto("visitors")
        .values({ workspace_id: a.workspaceId })
        .execute(),
    ).rejects.toThrow(/row-level security/);
  });

  it("does not leak the setting across withWorkspace calls", async () => {
    await withWorkspace(a.workspaceId, async () => {});
    const rows = await app.selectFrom("conversations").select("id").execute();
    expect(rows).toEqual([]);
  });

  it("cannot read Neon Auth tables", async () => {
    await expect(
      app
        .selectFrom("neon_auth.member" as never)
        .selectAll()
        .execute(),
    ).rejects.toThrow(/permission denied/);
  });
});
