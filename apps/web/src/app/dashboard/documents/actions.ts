"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getTeammate, type Teammate } from "@/lib/auth/teammate";
import {
  countDocumentNames,
  deleteDocument,
  documentNameExists,
  getDocument,
  insertDocument,
  setDocumentStatus,
} from "@/lib/db/queries/documents";
import { withWorkspace } from "@/lib/db/with-workspace";
import {
  checkUpload,
  DOCUMENTS_MAX,
  documentObjectKey,
  UPLOAD_DIDNT_FINISH,
  uploadInputSchema,
} from "@/lib/documents/upload";
import { deleteObject, headObject, presignUpload } from "@/lib/storage/s3";

type Failure = { ok: false; error: string };
export type DocumentActionResult = { ok: true } | Failure;
export type CreateUploadResult =
  | { ok: true; documentId: string; uploadUrl: string; contentType: string }
  | Failure;

const ERRORS = {
  signedOut: "Your session ended. Sign in again.",
  notFound: "That Document no longer exists. Refresh the page.",
  failed: "Something went wrong. Try again.",
  limit: `You've reached ${DOCUMENTS_MAX} Documents. Delete one to upload another.`,
  processingUnavailable: "Processing isn't available right now.",
  fileMissing: "The stored file is missing. Upload the file again.",
} as const;

// Retry fires the request and moves on: processing can take minutes and the
// list polls for the result.
const INGEST_START_TIMEOUT_MS = 3_000;

const documentId = z.uuid();

async function requireTeammate(): Promise<
  { ok: true; teammate: Teammate } | Failure
> {
  const teammate = await getTeammate();
  return teammate
    ? { ok: true, teammate }
    : { ok: false, error: ERRORS.signedOut };
}

/** Overview's setup step and this page both read Documents. */
function revalidateDashboard() {
  revalidatePath("/dashboard", "layout");
}

/**
 * Records a new Document (`uploading`) and returns a presigned PUT URL. The
 * object's arrival starts processing in the ingest function.
 */
export async function createUpload(input: {
  name: string;
  size: number;
  type: string;
}): Promise<CreateUploadResult> {
  const shape = uploadInputSchema.safeParse(input);
  if (!shape.success) return { ok: false, error: ERRORS.failed };
  const file = checkUpload(shape.data);
  if (!file.ok) return file;

  const auth = await requireTeammate();
  if (!auth.ok) return auth;
  const { teammate } = auth;

  try {
    const id = await withWorkspace(teammate.workspaceId, async (db) => {
      // A same-name upload replaces a Document, so it doesn't need a slot.
      if (
        !(await documentNameExists(db, file.name)) &&
        (await countDocumentNames(db)) >= DOCUMENTS_MAX
      ) {
        return null;
      }
      return insertDocument(db, {
        workspaceId: teammate.workspaceId,
        name: file.name,
        contentType: file.contentType,
        sizeBytes: file.size,
        uploadedBy: teammate.id,
      });
    });
    if (!id) return { ok: false, error: ERRORS.limit };

    const uploadUrl = await presignUpload(
      documentObjectKey(teammate.workspaceId, id),
      file.contentType,
    ).catch(async (err) => {
      // Don't leave a row that can never receive its file.
      await withWorkspace(teammate.workspaceId, (db) =>
        deleteDocument(db, id),
      ).catch(() => {});
      throw err;
    });
    revalidateDashboard();
    return {
      ok: true,
      documentId: id,
      uploadUrl,
      contentType: file.contentType,
    };
  } catch (err) {
    console.error("[documents] createUpload failed", err);
    return { ok: false, error: "Couldn't start the upload. Try again." };
  }
}

/** The browser's PUT failed: show it as failed instead of uploading. */
export async function markUploadFailed(
  id: string,
): Promise<DocumentActionResult> {
  if (!documentId.safeParse(id).success) {
    return { ok: false, error: ERRORS.notFound };
  }
  const auth = await requireTeammate();
  if (!auth.ok) return auth;
  try {
    await withWorkspace(auth.teammate.workspaceId, (db) =>
      setDocumentStatus(
        db,
        id,
        { status: "failed", error: UPLOAD_DIDNT_FINISH },
        ["uploading"],
      ),
    );
  } catch (err) {
    console.error("[documents] markUploadFailed failed", err);
    return { ok: false, error: ERRORS.failed };
  }
  revalidateDashboard();
  return { ok: true };
}

/** Removes the Document and its Passages, then its stored file. */
export async function deleteDocumentAction(
  id: string,
): Promise<DocumentActionResult> {
  if (!documentId.safeParse(id).success) {
    return { ok: false, error: ERRORS.notFound };
  }
  const auth = await requireTeammate();
  if (!auth.ok) return auth;
  const { workspaceId } = auth.teammate;
  try {
    const deleted = await withWorkspace(workspaceId, (db) =>
      deleteDocument(db, id),
    );
    if (!deleted) return { ok: false, error: ERRORS.notFound };
  } catch (err) {
    console.error("[documents] delete failed", err);
    return { ok: false, error: "Couldn't delete it. Try again." };
  }
  revalidateDashboard();
  // Best effort: the row (and so search) is already gone.
  await deleteObject(documentObjectKey(workspaceId, id)).catch((err) => {
    console.error("[documents] delete object failed", { id, err });
  });
  return { ok: true };
}

/** Reprocesses a failed Document's stored file in the ingest function. */
export async function retryDocument(id: string): Promise<DocumentActionResult> {
  if (!documentId.safeParse(id).success) {
    return { ok: false, error: ERRORS.notFound };
  }
  const auth = await requireTeammate();
  if (!auth.ok) return auth;
  const { workspaceId } = auth.teammate;

  const functionUrl = process.env.INGEST_FUNCTION_URL?.replace(/\/+$/, "");
  const secret = process.env.INGEST_SECRET;
  if (!functionUrl || !secret) {
    console.error(
      "[documents] retry: INGEST_FUNCTION_URL or INGEST_SECRET unset",
    );
    return { ok: false, error: ERRORS.processingUnavailable };
  }

  try {
    const doc = await withWorkspace(workspaceId, (db) => getDocument(db, id));
    if (!doc) return { ok: false, error: ERRORS.notFound };
    if (doc.status !== "failed") return { ok: true };

    const key = documentObjectKey(workspaceId, id);
    if (!(await headObject(key))) {
      await withWorkspace(workspaceId, (db) =>
        setDocumentStatus(db, id, {
          status: "failed",
          error: UPLOAD_DIDNT_FINISH,
        }),
      );
      revalidateDashboard();
      return { ok: false, error: ERRORS.fileMissing };
    }

    const moved = await withWorkspace(workspaceId, (db) =>
      setDocumentStatus(db, id, { status: "processing" }, ["failed"]),
    );
    if (!moved) return { ok: true };
    revalidateDashboard();

    const started = await startReprocessing(functionUrl, secret, {
      workspaceId,
      documentId: id,
    });
    if (!started) {
      await withWorkspace(workspaceId, (db) =>
        setDocumentStatus(
          db,
          id,
          { status: "failed", error: doc.error ?? "Processing failed." },
          ["processing"],
        ),
      );
      return { ok: false, error: "Processing couldn't start. Try again." };
    }
    return { ok: true };
  } catch (err) {
    console.error("[documents] retry failed", err);
    return { ok: false, error: ERRORS.failed };
  }
}

/** True once the function accepted the job, or is still working on it. */
async function startReprocessing(
  functionUrl: string,
  secret: string,
  body: { workspaceId: string; documentId: string },
): Promise<boolean> {
  try {
    const res = await fetch(`${functionUrl}/reprocess`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(INGEST_START_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error("[documents] reprocess rejected", {
        status: res.status,
        documentId: body.documentId,
      });
    }
    return res.ok;
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") return true;
    console.error("[documents] reprocess request failed", err);
    return false;
  }
}
