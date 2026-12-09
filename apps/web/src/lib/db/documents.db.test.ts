import type { DB } from "@db/types";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import {
  countDocumentNames,
  deleteDocument,
  documentNameExists,
  getDocument,
  insertDocument,
  listDocuments,
  setDocumentStatus,
} from "./queries/documents";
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

const embedding = sql<string>`${JSON.stringify(Array(1024).fill(0.01))}::vector`;

function newDoc(workspaceId: string, name = "Pricing.md") {
  return {
    workspaceId,
    name,
    contentType: "text/markdown",
    sizeBytes: 1200,
    uploadedBy: "user-test",
  };
}

async function addPassage(
  db: Kysely<DB>,
  workspaceId: string,
  documentId: string,
  position = 0,
) {
  return db
    .insertInto("passages")
    .values({
      workspace_id: workspaceId,
      document_id: documentId,
      position,
      content: "Plans start at $10.",
      embedding,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
}

it("isolates Documents and Passages per Workspace", async () => {
  const a = await createFixture(system);
  const b = await createFixture(system);
  created.push(a.workspaceId, b.workspaceId);

  const bDoc = await withWorkspace(b.workspaceId, (db) =>
    insertDocument(db, newDoc(b.workspaceId)),
  );
  await addPassage(system, b.workspaceId, bDoc);

  await withWorkspace(a.workspaceId, async (db) => {
    // Read
    expect(await listDocuments(db)).toEqual([]);
    expect(await getDocument(db, bDoc)).toBeUndefined();
    expect(await countDocumentNames(db)).toBe(0);
    expect(await documentNameExists(db, "Pricing.md")).toBe(false);
    expect(await db.selectFrom("passages").selectAll().execute()).toEqual([]);
    // Update and delete
    expect(
      await setDocumentStatus(db, bDoc, { status: "failed", error: "x" }),
    ).toBe(false);
    expect(await deleteDocument(db, bDoc)).toBe(false);
    const passageUpdate = await db
      .updateTable("passages")
      .set({ content: "hacked" })
      .executeTakeFirst();
    expect(Number(passageUpdate.numUpdatedRows)).toBe(0);
    const passageDelete = await db.deleteFrom("passages").executeTakeFirst();
    expect(Number(passageDelete.numDeletedRows)).toBe(0);
  });

  // Insert into B while scoped to A: RLS rejects the row.
  await expect(
    withWorkspace(a.workspaceId, (db) =>
      insertDocument(db, newDoc(b.workspaceId)),
    ),
  ).rejects.toThrow(/row-level security/);
  await expect(
    withWorkspace(a.workspaceId, (db) =>
      db
        .insertInto("passages")
        .values({
          workspace_id: b.workspaceId,
          document_id: bDoc,
          position: 1,
          content: "x",
          embedding,
        })
        .execute(),
    ),
  ).rejects.toThrow(/row-level security/);
  // A Passage in A can't point at B's Document either (composite FK).
  await expect(
    withWorkspace(a.workspaceId, (db) =>
      db
        .insertInto("passages")
        .values({
          workspace_id: a.workspaceId,
          document_id: bDoc,
          position: 1,
          content: "x",
          embedding,
        })
        .execute(),
    ),
  ).rejects.toThrow();

  // B is untouched.
  const bView = await withWorkspace(b.workspaceId, async (db) => ({
    doc: await getDocument(db, bDoc),
    passages: await db.selectFrom("passages").select("content").execute(),
  }));
  expect(bView.doc).toMatchObject({ status: "uploading", error: null });
  expect(bView.passages).toEqual([{ content: "Plans start at $10." }]);

  // Deleting in its own Workspace takes the Passages with it.
  expect(
    await withWorkspace(b.workspaceId, (db) => deleteDocument(db, bDoc)),
  ).toBe(true);
  const left = await system
    .selectFrom("passages")
    .select("id")
    .where("document_id", "=", bDoc)
    .execute();
  expect(left).toEqual([]);
});

it("moves status only from the expected states", async () => {
  const f = await createFixture(system);
  created.push(f.workspaceId);
  await withWorkspace(f.workspaceId, async (db) => {
    const id = await insertDocument(db, newDoc(f.workspaceId));
    expect(
      await setDocumentStatus(db, id, { status: "processing" }, ["failed"]),
    ).toBe(false);
    expect(
      await setDocumentStatus(db, id, { status: "failed", error: "Nope." }, [
        "uploading",
      ]),
    ).toBe(true);
    expect(await getDocument(db, id)).toMatchObject({
      status: "failed",
      error: "Nope.",
    });
    expect(
      await setDocumentStatus(db, id, { status: "processing" }, ["failed"]),
    ).toBe(true);
    expect(await getDocument(db, id)).toMatchObject({
      status: "processing",
      error: null,
    });
  });
});

it("counts distinct names toward the 50 Document limit", async () => {
  const f = await createFixture(system);
  created.push(f.workspaceId);
  await system
    .insertInto("documents")
    .values(
      Array.from({ length: 50 }, (_, i) => ({
        workspace_id: f.workspaceId,
        name: `Doc ${i}.md`,
        content_type: "text/markdown",
        size_bytes: 10,
        uploaded_by: "user-test",
        status: "ready",
      })),
    )
    .execute();

  await withWorkspace(f.workspaceId, async (db) => {
    expect(await countDocumentNames(db)).toBe(50);
    // A same-name replacement in progress doesn't take a second slot.
    await insertDocument(db, newDoc(f.workspaceId, "Doc 7.md"));
    expect(await countDocumentNames(db)).toBe(50);
    expect(await documentNameExists(db, "Doc 7.md")).toBe(true);
    expect(await documentNameExists(db, "Doc 50.md")).toBe(false);
    expect(await listDocuments(db)).toHaveLength(51);
  });
});
