import "server-only";
import {
  EMBED_BATCH_SIZE,
  embedDocuments,
  extractPassages,
  failureFor,
  MAX_FILE_BYTES,
  ProcessingFailure,
  passageEmbeddingText,
} from "@askdesk/knowledge";
import {
  type ClaimedDocument,
  claimDocument,
  markProcessingFailed,
  saveProcessedDocument,
  touchProcessing,
} from "@/lib/db/queries/documents";
import { withWorkspace } from "@/lib/db/with-workspace";
import { deleteObject, getObjectBytes, headObject } from "@/lib/storage/s3";
import { STALE_PROCESSING_MS } from "./display";
import { createLimiter } from "./limit";
import { documentObjectKey } from "./upload";

// Document processing runs in the web server, not a Neon Function, because
// embeddings come from Ollama, which a Function can't reach (ADR 0004).
// It runs in `after()` and is best-effort: a Document whose worker dies shows
// as failed with Retry once it has made no progress for STALE_PROCESSING_MS.

/**
 * Documents processed at once per server process, so a multi-file upload
 * doesn't flood Ollama (or a small machine's memory). The rest wait.
 */
const MAX_CONCURRENT = 2;
const limiter = createLimiter(MAX_CONCURRENT);

/** Passages embedded between progress marks (keeps a long file from looking stale). */
const EMBED_CHUNK = EMBED_BATCH_SIZE * 4;

export type ProcessOutcome =
  | { outcome: "ready"; passageCount: number; replaced: number }
  | { outcome: "failed"; reason: string }
  | { outcome: "skipped"; why: string };

/**
 * Moves the Document to `processing` if it may be (re)processed. Null when
 * it doesn't exist in this Workspace or is already being processed. The
 * caller must have verified the Teammate belongs to `workspaceId`.
 */
export async function claimForProcessing(
  workspaceId: string,
  documentId: string,
): Promise<ClaimedDocument | null> {
  const staleBefore = new Date(Date.now() - STALE_PROCESSING_MS);
  const doc = await withWorkspace(workspaceId, (db) =>
    claimDocument(db, documentId, staleBefore),
  );
  return doc ?? null;
}

/**
 * Processes a claimed Document: reads its file, extracts text locally, splits
 * it into Passages, embeds them and saves, ending `ready` or `failed`. Waits
 * for a free slot first. Never throws.
 */
export function processClaimedDocument(
  workspaceId: string,
  doc: ClaimedDocument,
): Promise<ProcessOutcome> {
  return limiter.run(() => run(workspaceId, doc));
}

/** Claim and process in one call (double triggers process once). */
export async function processDocument(
  workspaceId: string,
  documentId: string,
): Promise<ProcessOutcome> {
  let doc: ClaimedDocument | null;
  try {
    doc = await claimForProcessing(workspaceId, documentId);
  } catch (error) {
    log(documentId, {
      outcome: "skipped",
      why: "claim failed",
      error: name(error),
    });
    return { outcome: "skipped", why: "claim failed" };
  }
  if (!doc) return { outcome: "skipped", why: "not claimable" };
  return processClaimedDocument(workspaceId, doc);
}

async function run(
  workspaceId: string,
  doc: ClaimedDocument,
): Promise<ProcessOutcome> {
  const startedAt = Date.now();
  const touch = () =>
    withWorkspace(workspaceId, (db) => touchProcessing(db, doc.id));
  let failure: ProcessingFailure;
  try {
    // It may have waited for a slot: restart the stale clock, and stop if it
    // was deleted meanwhile.
    if (!(await touch())) {
      log(doc.id, { outcome: "skipped", why: "deleted or reclaimed" });
      return { outcome: "skipped", why: "deleted or reclaimed" };
    }

    const bytes = await readFile(documentObjectKey(workspaceId, doc.id));
    const { kind, passages } = await extractPassages(doc.name, bytes);

    const vectors: number[][] = [];
    for (let i = 0; i < passages.length; i += EMBED_CHUNK) {
      if (i > 0) await touch();
      vectors.push(
        ...(await embedDocuments(
          passages.slice(i, i + EMBED_CHUNK).map(passageEmbeddingText),
        )),
      );
    }

    const saved = await withWorkspace(workspaceId, (db) =>
      saveProcessedDocument(
        db,
        { workspaceId, id: doc.id },
        passages.map((p, i) => ({ ...p, embedding: vectors[i] ?? [] })),
      ),
    );
    if (!saved) {
      log(doc.id, { outcome: "skipped", why: "deleted during processing" });
      return { outcome: "skipped", why: "deleted during processing" };
    }
    // Best effort, after commit: the replaced rows are already gone.
    await Promise.all(
      saved.replacedIds.map((id) =>
        deleteObject(documentObjectKey(workspaceId, id)).catch((error) =>
          log(id, { event: "storage_delete_failed", error: name(error) }),
        ),
      ),
    );
    log(doc.id, {
      outcome: "ready",
      kind,
      passageCount: passages.length,
      replaced: saved.replacedIds.length,
      ms: Date.now() - startedAt,
    });
    return {
      outcome: "ready",
      passageCount: passages.length,
      replaced: saved.replacedIds.length,
    };
  } catch (error) {
    failure = failureFor(error);
    log(doc.id, {
      outcome: "failed",
      code: failure.code,
      cause: failure.cause === undefined ? undefined : name(failure.cause),
      ms: Date.now() - startedAt,
    });
  }

  try {
    await withWorkspace(workspaceId, (db) =>
      markProcessingFailed(db, doc.id, failure.message),
    );
  } catch (error) {
    // The stale guard will show it as failed with Retry.
    log(doc.id, { outcome: "mark_failed_error", error: name(error) });
  }
  return { outcome: "failed", reason: failure.message };
}

/** The stored file, after checking it exists and is within the size limit. */
async function readFile(key: string): Promise<Uint8Array> {
  let head: Awaited<ReturnType<typeof headObject>>;
  let bytes: Uint8Array | null;
  try {
    head = await headObject(key);
    if (!head) throw new ProcessingFailure("missing_object");
    if (head.size > MAX_FILE_BYTES) throw new ProcessingFailure("too_large");
    bytes = await getObjectBytes(key);
  } catch (error) {
    if (error instanceof ProcessingFailure) throw error;
    throw new ProcessingFailure("unavailable", { cause: error });
  }
  if (!bytes) throw new ProcessingFailure("missing_object");
  if (bytes.byteLength > MAX_FILE_BYTES)
    throw new ProcessingFailure("too_large");
  return bytes;
}

function log(documentId: string, fields: Record<string, unknown>) {
  const line = JSON.stringify({
    event: "document_processing",
    documentId,
    ...fields,
  });
  if (fields.outcome === "ready" || fields.outcome === "skipped")
    console.log(line);
  else console.error(line);
}

function name(error: unknown): string {
  if (error instanceof Error)
    return `${error.name}: ${error.message}`.slice(0, 300);
  return String(error).slice(0, 300);
}
