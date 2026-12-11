import type { DB } from "@db/types";
import { type Kysely, sql } from "kysely";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createFixture, dropFixture, rawDb } from "../../../test/db-helpers";
import {
  claimDocument,
  countDocumentNames,
  deleteDocument,
  documentNameExists,
  getDocument,
  insertDocument,
  listDocuments,
  markProcessingFailed,
  saveProcessedDocument,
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

const DIMS = 768;
const embedding = sql<string>`${JSON.stringify(Array(DIMS).fill(0.01))}::vector`;
const vector = (x: number) => Array(DIMS).fill(x) as number[];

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

async function passagesOf(documentId: string) {
  return system
    .selectFrom("passages")
    .select(["position", "content"])
    .where("document_id", "=", documentId)
    .orderBy("position")
    .execute();
}

it("claims a Document for processing once, and a stale one again", async () => {
  const f = await createFixture(system);
  created.push(f.workspaceId);
  const longAgo = new Date(Date.now() - 60 * 60_000);
  await withWorkspace(f.workspaceId, async (db) => {
    const id = await insertDocument(db, newDoc(f.workspaceId));
    const claimed = await claimDocument(db, id, longAgo);
    expect(claimed).toMatchObject({ id, name: "Pricing.md" });
    // A double trigger: already processing and not stale.
    expect(await claimDocument(db, id, longAgo)).toBeUndefined();
    // No progress since `staleBefore`: claimable again.
    expect(
      await claimDocument(db, id, new Date(Date.now() + 60_000)),
    ).toMatchObject({ id });
    // Failed: claimable (Retry), and the error is cleared.
    expect(await markProcessingFailed(db, id, "Nope.")).toBe(true);
    expect(await getDocument(db, id)).toMatchObject({
      status: "failed",
      error: "Nope.",
    });
    expect(await claimDocument(db, id, longAgo)).toBeDefined();
    expect(await getDocument(db, id)).toMatchObject({
      status: "processing",
      error: null,
    });
    // Ready: not claimable.
    await saveProcessedDocument(db, { workspaceId: f.workspaceId, id }, []);
    expect(await claimDocument(db, id, new Date(Date.now() + 60_000))).toBe(
      undefined,
    );
    // Marking failed only touches a processing row.
    expect(await markProcessingFailed(db, id, "Late.")).toBe(false);
  });
});

it("reprocessing replaces a Document's Passages with 768-dimension vectors", async () => {
  const f = await createFixture(system);
  created.push(f.workspaceId);
  const ws = f.workspaceId;
  const id = await withWorkspace(ws, (db) => insertDocument(db, newDoc(ws)));
  const passage = (position: number, content: string) => ({
    position,
    heading: "Pricing",
    content,
    embedding: vector(0.02 + position / 100),
  });

  await withWorkspace(ws, (db) =>
    saveProcessedDocument(db, { workspaceId: ws, id }, [
      passage(0, "old 0"),
      passage(1, "old 1"),
      passage(2, "old 2"),
    ]),
  );
  expect(await passagesOf(id)).toHaveLength(3);

  await withWorkspace(ws, (db) =>
    saveProcessedDocument(db, { workspaceId: ws, id }, [passage(0, "new 0")]),
  );
  expect(await passagesOf(id)).toEqual([{ position: 0, content: "new 0" }]);
  expect(await withWorkspace(ws, (db) => getDocument(db, id))).toMatchObject({
    status: "ready",
    passageCount: 1,
    error: null,
  });

  const dims = await sql<{ dims: number }>`
    select vector_dims(embedding) as dims from passages where document_id = ${id}
  `.execute(system);
  expect(dims.rows).toEqual([{ dims: DIMS }]);

  // A wrong-length vector never reaches the database.
  await expect(
    withWorkspace(ws, (db) =>
      saveProcessedDocument(db, { workspaceId: ws, id }, [
        { ...passage(0, "bad"), embedding: [0.1, 0.2] },
      ]),
    ),
  ).rejects.toThrow(/768-dimension/);
  expect(await passagesOf(id)).toEqual([{ position: 0, content: "new 0" }]);
});

it("replaces an older same-name Document once the new one is ready", async () => {
  const f = await createFixture(system);
  created.push(f.workspaceId);
  const ws = f.workspaceId;
  const other = await withWorkspace(ws, (db) =>
    insertDocument(db, newDoc(ws, "FAQ.md")),
  );
  const older = await withWorkspace(ws, (db) => insertDocument(db, newDoc(ws)));
  await withWorkspace(ws, (db) =>
    saveProcessedDocument(db, { workspaceId: ws, id: older }, [
      { position: 0, heading: null, content: "v1", embedding: vector(0.1) },
    ]),
  );
  const newer = await withWorkspace(ws, (db) => insertDocument(db, newDoc(ws)));

  // A Document in another Workspace with the same name is untouched.
  const g = await createFixture(system);
  created.push(g.workspaceId);
  const elsewhere = await withWorkspace(g.workspaceId, (db) =>
    insertDocument(db, newDoc(g.workspaceId)),
  );

  const result = await withWorkspace(ws, (db) =>
    saveProcessedDocument(db, { workspaceId: ws, id: newer }, [
      { position: 0, heading: null, content: "v2", embedding: vector(0.2) },
    ]),
  );
  expect(result).toEqual({ replacedIds: [older] });
  expect(await passagesOf(older)).toEqual([]);
  expect(await passagesOf(newer)).toEqual([{ position: 0, content: "v2" }]);
  const names = await withWorkspace(ws, listDocuments);
  expect(names.map((d) => d.id).sort()).toEqual([newer, other].sort());
  expect(
    await withWorkspace(g.workspaceId, (db) => getDocument(db, elsewhere)),
  ).toBeDefined();

  // Saving a Document deleted meanwhile is a no-op.
  await withWorkspace(ws, (db) => deleteDocument(db, other));
  expect(
    await withWorkspace(ws, (db) =>
      saveProcessedDocument(db, { workspaceId: ws, id: other }, []),
    ),
  ).toBeNull();
});
