import { sql } from "kysely";
import { withWorkspace } from "./db";
import { embedPassages } from "./embed";
import { failureFor, type IngestFailure } from "./failure";
import { type DocumentRef, documentKey } from "./key";
import { toPassages } from "./parse";
import { detectKind } from "./sniff";
import { deleteObjects, errorName, readDocumentObject } from "./storage";

export type Outcome =
  | { outcome: "ready"; passageCount: number; replaced: number }
  | { outcome: "failed"; reason: string }
  | { outcome: "ignored"; why: string };

export interface StartedDocument {
  id: string;
  name: string;
}

const INSERT_BATCH = 200;

function log(ref: DocumentRef, fields: Record<string, unknown>) {
  console.log(
    JSON.stringify({ event: "ingest", documentId: ref.documentId, ...fields }),
  );
}

/**
 * Marks the Document `processing`. Returns null when there is no such
 * Document in that Workspace (deleted, or an object without a row).
 * Database errors propagate: they are transient, and the caller answers 503.
 */
export async function startProcessing(
  ref: DocumentRef,
): Promise<StartedDocument | null> {
  const row = await withWorkspace(ref.workspaceId, (db) =>
    db
      .updateTable("documents")
      .set({ status: "processing", error: null })
      .where("workspace_id", "=", ref.workspaceId)
      .where("id", "=", ref.documentId)
      .returning(["id", "name"])
      .executeTakeFirst(),
  );
  return row ?? null;
}

/**
 * Parses, splits, embeds and saves one Document, ending `ready` or `failed`.
 * Only database errors while recording the outcome escape (transient).
 */
export async function processStartedDocument(
  ref: DocumentRef,
  doc: StartedDocument,
): Promise<Outcome> {
  const startedAt = Date.now();
  let failure: IngestFailure;
  try {
    const bytes = await readDocumentObject(documentKey(ref));
    const kind = detectKind(doc.name, bytes);
    const passages = await toPassages(kind, bytes);
    const vectors = await embedPassages(
      passages.map((p) =>
        p.heading ? `${p.heading}\n\n${p.content}` : p.content,
      ),
    );
    const replacedIds = await withWorkspace(ref.workspaceId, async (db) => {
      const current = await db
        .selectFrom("documents")
        .select("id")
        .where("id", "=", ref.documentId)
        .forUpdate()
        .executeTakeFirst();
      if (!current) return null;
      await db
        .deleteFrom("passages")
        .where("document_id", "=", ref.documentId)
        .execute();
      for (let i = 0; i < passages.length; i += INSERT_BATCH) {
        await db
          .insertInto("passages")
          .values(
            passages.slice(i, i + INSERT_BATCH).map((p, j) => ({
              workspace_id: ref.workspaceId,
              document_id: ref.documentId,
              position: p.position,
              heading: p.heading,
              content: p.content,
              embedding: sql<string>`${JSON.stringify(vectors[i + j])}::vector`,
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
        .where("id", "=", ref.documentId)
        .execute();
      // Replace by filename (PRD §6): older Documents with this name go in
      // the same transaction, so search is never empty for the file.
      const replaced = await db
        .deleteFrom("documents")
        .where("workspace_id", "=", ref.workspaceId)
        .where("name", "=", doc.name)
        .where("id", "!=", ref.documentId)
        .where("created_at", "<", (eb) =>
          eb
            .selectFrom("documents")
            .select("created_at")
            .where("id", "=", ref.documentId),
        )
        .returning("id")
        .execute();
      return replaced.map((r) => r.id);
    });
    if (replacedIds === null) {
      log(ref, { outcome: "ignored", why: "deleted during processing" });
      return { outcome: "ignored", why: "deleted during processing" };
    }
    await deleteObjects(
      replacedIds.map((documentId) =>
        documentKey({ workspaceId: ref.workspaceId, documentId }),
      ),
    );
    log(ref, {
      outcome: "ready",
      kind,
      passageCount: passages.length,
      replaced: replacedIds.length,
      ms: Date.now() - startedAt,
    });
    return {
      outcome: "ready",
      passageCount: passages.length,
      replaced: replacedIds.length,
    };
  } catch (error) {
    failure = failureFor(error);
    console.error(
      JSON.stringify({
        event: "ingest",
        documentId: ref.documentId,
        outcome: "failed",
        code: failure.code,
        cause:
          failure.cause === undefined ? undefined : errorName(failure.cause),
        ms: Date.now() - startedAt,
      }),
    );
  }
  return markFailed(ref, failure);
}

/** Records the failure; a failed Document has no Passages in search. */
async function markFailed(
  ref: DocumentRef,
  failure: IngestFailure,
): Promise<Outcome> {
  const updated = await withWorkspace(ref.workspaceId, async (db) => {
    await db
      .deleteFrom("passages")
      .where("document_id", "=", ref.documentId)
      .execute();
    return db
      .updateTable("documents")
      .set({
        status: "failed",
        error: failure.message,
        passage_count: 0,
        processed_at: sql`now()`,
      })
      .where("id", "=", ref.documentId)
      .returning("id")
      .executeTakeFirst();
  });
  if (!updated) return { outcome: "ignored", why: "deleted during processing" };
  return { outcome: "failed", reason: failure.message };
}

/** The whole pipeline for a trigger delivery. */
export async function processDocument(ref: DocumentRef): Promise<Outcome> {
  const doc = await startProcessing(ref);
  if (!doc) {
    log(ref, { outcome: "ignored", why: "no such document" });
    return { outcome: "ignored", why: "no such document" };
  }
  return processStartedDocument(ref, doc);
}
