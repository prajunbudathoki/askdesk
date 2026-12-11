"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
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
import { displayStatus } from "@/lib/documents/display";
import {
  claimForProcessing,
  processClaimedDocument,
} from "@/lib/documents/process";
import {
  checkUpload,
  DOCUMENTS_MAX,
  documentObjectKey,
  UPLOAD_DIDNT_FINISH,
  uploadInputSchema,
} from "@/lib/documents/upload";
import { deleteObject, presignUpload } from "@/lib/storage/s3";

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
} as const;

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
 * uploader calls `completeUpload` once its PUT succeeds.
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

/**
 * The browser's PUT succeeded: start processing. Answers at once; processing
 * runs after the response (`after`), and the list polls for the result.
 */
export async function completeUpload(
  id: string,
): Promise<DocumentActionResult> {
  if (!documentId.safeParse(id).success) {
    return { ok: false, error: ERRORS.notFound };
  }
  const auth = await requireTeammate();
  if (!auth.ok) return auth;
  const { workspaceId } = auth.teammate;
  try {
    const doc = await withWorkspace(workspaceId, (db) => getDocument(db, id));
    if (!doc) return { ok: false, error: ERRORS.notFound };
    // Already started (a double call) or finished: nothing to do.
    if (doc.status !== "uploading") return { ok: true };
    const claimed = await claimForProcessing(workspaceId, id);
    if (claimed) after(() => processClaimedDocument(workspaceId, claimed));
  } catch (err) {
    console.error("[documents] completeUpload failed", err);
    return { ok: false, error: ERRORS.failed };
  }
  revalidateDashboard();
  return { ok: true };
}

/** Reprocesses a failed (or stopped) Document's stored file. */
export async function retryDocument(id: string): Promise<DocumentActionResult> {
  if (!documentId.safeParse(id).success) {
    return { ok: false, error: ERRORS.notFound };
  }
  const auth = await requireTeammate();
  if (!auth.ok) return auth;
  const { workspaceId } = auth.teammate;

  try {
    const doc = await withWorkspace(workspaceId, (db) => getDocument(db, id));
    if (!doc) return { ok: false, error: ERRORS.notFound };
    const display = displayStatus(doc, new Date());
    if (display.kind !== "failed" || !display.canRetry) return { ok: true };

    const claimed = await claimForProcessing(workspaceId, id);
    if (claimed) after(() => processClaimedDocument(workspaceId, claimed));
  } catch (err) {
    console.error("[documents] retry failed", err);
    return { ok: false, error: ERRORS.failed };
  }
  revalidateDashboard();
  return { ok: true };
}
