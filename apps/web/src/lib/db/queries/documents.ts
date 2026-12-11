import { toVectorLiteral } from "@askdesk/knowledge";
import { sql } from "kysely";
import type { DocumentRecord } from "@/lib/documents/display";
import { type DocumentStatus, documentStatus } from "@/lib/documents/upload";
import type { WorkspaceDb } from "../with-workspace";

const columns = [
  "id",
  "name",
  "content_type",
  "size_bytes",
  "status",
  "error",
  "passage_count",
  "created_at",
  "processed_at",
] as const;

type Row = {
  id: string;
  name: string;
  content_type: string;
  size_bytes: number;
  status: string;
  error: string | null;
  passage_count: number;
  created_at: Date;
  processed_at: Date | null;
};

function toRecord(r: Row): DocumentRecord {
  const status = documentStatus.safeParse(r.status);
  return {
    id: r.id,
    name: r.name,
    contentType: r.content_type,
    sizeBytes: r.size_bytes,
    // The table's check constraint makes anything else impossible.
    status: status.success ? status.data : "failed",
    error: r.error,
    passageCount: r.passage_count,
    createdAt: r.created_at,
    processedAt: r.processed_at,
  };
}

/** Every Document in the Workspace, newest first. */
export async function listDocuments(
  db: WorkspaceDb,
): Promise<DocumentRecord[]> {
  const rows = await db
    .selectFrom("documents")
    .select(columns)
    .orderBy("created_at", "desc")
    .execute();
  return rows.map(toRecord);
}

/**
 * Documents counted toward the 50 limit: distinct names, so a same-name
 * replacement in progress doesn't count twice.
 */
export async function countDocumentNames(db: WorkspaceDb): Promise<number> {
  const { count } = await db
    .selectFrom("documents")
    .select((eb) => eb.fn.count<string>("name").distinct().as("count"))
    .executeTakeFirstOrThrow();
  return Number(count);
}

export async function documentNameExists(
  db: WorkspaceDb,
  name: string,
): Promise<boolean> {
  const row = await db
    .selectFrom("documents")
    .select("id")
    .where("name", "=", name)
    .limit(1)
    .executeTakeFirst();
  return row !== undefined;
}

export async function insertDocument(
  db: WorkspaceDb,
  doc: {
    workspaceId: string;
    name: string;
    contentType: string;
    sizeBytes: number;
    uploadedBy: string;
  },
): Promise<string> {
  const { id } = await db
    .insertInto("documents")
    .values({
      workspace_id: doc.workspaceId,
      name: doc.name,
      content_type: doc.contentType,
      size_bytes: doc.sizeBytes,
      uploaded_by: doc.uploadedBy,
      status: "uploading",
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return id;
}

export async function getDocument(
  db: WorkspaceDb,
  id: string,
): Promise<DocumentRecord | undefined> {
  const row = await db
    .selectFrom("documents")
    .select(columns)
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? toRecord(row) : undefined;
}

/**
 * Moves a Document to `status` (`error` only with `failed`). With `from`, only
 * when it is currently in one of those states, so a stale browser can't undo
 * processing's progress. Returns whether a row changed.
 */
export async function setDocumentStatus(
  db: WorkspaceDb,
  id: string,
  next:
    | { status: "failed"; error: string }
    | { status: Exclude<DocumentStatus, "failed"> },
  from?: DocumentStatus[],
): Promise<boolean> {
  let query = db
    .updateTable("documents")
    .set({
      status: next.status,
      error: next.status === "failed" ? next.error : null,
    })
    .where("id", "=", id);
  if (from?.length) query = query.where("status", "in", from);
  const result = await query.executeTakeFirst();
  return Number(result.numUpdatedRows) > 0;
}

/** Deletes a Document; its Passages go with it (FK cascade). */
export async function deleteDocument(
  db: WorkspaceDb,
  id: string,
): Promise<boolean> {
  const result = await db
    .deleteFrom("documents")
    .where("id", "=", id)
    .executeTakeFirst();
  return Number(result.numDeletedRows) > 0;
}

export type ClaimedDocument = { id: string; name: string; createdAt: Date };

/**
 * Moves a Document to `processing` if it may be (re)processed: `uploading`,
 * `failed`, or `processing` with no progress since `staleBefore` (a worker
 * that died). Conditional, so a double trigger processes once. While
 * processing, `processed_at` is when the current attempt last made progress;
 * once `ready` or `failed`, when it finished.
 */
export async function claimDocument(
  db: WorkspaceDb,
  id: string,
  staleBefore: Date,
): Promise<ClaimedDocument | undefined> {
  const row = await db
    .updateTable("documents")
    .set({ status: "processing", error: null, processed_at: sql`now()` })
    .where("id", "=", id)
    .where((eb) =>
      eb.or([
        eb("status", "in", ["uploading", "failed"]),
        eb.and([
          eb("status", "=", "processing"),
          eb(eb.fn.coalesce("processed_at", "created_at"), "<", staleBefore),
        ]),
      ]),
    )
    .returning(["id", "name", "created_at"])
    .executeTakeFirst();
  return row && { id: row.id, name: row.name, createdAt: row.created_at };
}

/** Records progress on a claimed Document, so it doesn't look stale. */
export async function touchProcessing(
  db: WorkspaceDb,
  id: string,
): Promise<boolean> {
  const result = await db
    .updateTable("documents")
    .set({ processed_at: sql`now()` })
    .where("id", "=", id)
    .where("status", "=", "processing")
    .executeTakeFirst();
  return Number(result.numUpdatedRows) > 0;
}

export type ProcessedPassage = {
  position: number;
  heading: string | null;
  content: string;
  embedding: number[];
};

const INSERT_BATCH = 200;

/**
 * Saves a processed Document in the caller's transaction: replaces its
 * Passages, marks it `ready`, and deletes older Documents with the same name
 * (replace by filename, PRD §6), so search is never empty for the file.
 * Returns the replaced Documents' ids (their stored files are the caller's to
 * delete after commit), or null when the Document was deleted meanwhile.
 */
export async function saveProcessedDocument(
  db: WorkspaceDb,
  doc: { workspaceId: string; id: string },
  passages: ProcessedPassage[],
): Promise<{ replacedIds: string[] } | null> {
  const current = await db
    .selectFrom("documents")
    .select("name")
    .where("id", "=", doc.id)
    .forUpdate()
    .executeTakeFirst();
  if (!current) return null;

  await db.deleteFrom("passages").where("document_id", "=", doc.id).execute();
  for (let i = 0; i < passages.length; i += INSERT_BATCH) {
    await db
      .insertInto("passages")
      .values(
        passages.slice(i, i + INSERT_BATCH).map((p) => ({
          workspace_id: doc.workspaceId,
          document_id: doc.id,
          position: p.position,
          heading: p.heading,
          content: p.content,
          // Raw SQL only for the pgvector cast.
          embedding: sql<string>`${toVectorLiteral(p.embedding)}::vector`,
        })),
      )
      .execute();
  }
  await db
    .updateTable("documents")
    .set({
      status: "ready",
      error: null,
      passage_count: passages.length,
      processed_at: sql`now()`,
    })
    .where("id", "=", doc.id)
    .execute();

  const replaced = await db
    .deleteFrom("documents")
    .where("name", "=", current.name)
    .where("id", "!=", doc.id)
    // Compared in SQL: a JS Date would drop the microseconds.
    .where("created_at", "<", (eb) =>
      eb.selectFrom("documents").select("created_at").where("id", "=", doc.id),
    )
    .returning("id")
    .execute();
  return { replacedIds: replaced.map((r) => r.id) };
}

/**
 * Ends a processing attempt as `failed` with a one-line reason. A failed
 * Document has no Passages in search. Only touches a `processing` row, so it
 * can't undo a later attempt's result. Returns whether a row changed.
 */
export async function markProcessingFailed(
  db: WorkspaceDb,
  id: string,
  reason: string,
): Promise<boolean> {
  const updated = await db
    .updateTable("documents")
    .set({
      status: "failed",
      error: reason,
      passage_count: 0,
      processed_at: sql`now()`,
    })
    .where("id", "=", id)
    .where("status", "=", "processing")
    .executeTakeFirst();
  if (Number(updated.numUpdatedRows) === 0) return false;
  await db.deleteFrom("passages").where("document_id", "=", id).execute();
  return true;
}
