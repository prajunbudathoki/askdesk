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
 * the ingest function's progress. Returns whether a row changed.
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
