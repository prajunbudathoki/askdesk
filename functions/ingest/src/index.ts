// Neon Function `ingest`: Document processing (TECH-STACK §9, Flow A).
//   POST /ingest     object-storage upload trigger (verified by parseTriggerDelivery)
//   POST /reprocess  manual Retry from the web app (Bearer INGEST_SECRET), answers 202
import { waitUntil } from "@neon/functions";
import { parseTriggerDelivery } from "@neon/functions/triggers";
import { hasBearer } from "./auth";
import { storageBucket } from "./config";
import { type DocumentRef, isUuid, parseDocumentKey } from "./key";
import {
  processDocument,
  processStartedDocument,
  startProcessing,
} from "./pipeline";
import { errorName } from "./storage";

const RETRY_AFTER_SECONDS = "30";

function json(
  body: unknown,
  status = 200,
  headers?: Record<string, string>,
): Response {
  return Response.json(body, { status, headers });
}

function transient(error: unknown, documentId?: string): Response {
  console.error(
    JSON.stringify({
      event: "ingest",
      documentId,
      outcome: "transient_error",
      error: errorName(error),
    }),
  );
  return json({ error: "temporarily unavailable" }, 503, {
    "Retry-After": RETRY_AFTER_SECONDS,
  });
}

async function handleTrigger(request: Request): Promise<Response> {
  const parsed = await parseTriggerDelivery(request);
  if (!parsed.ok) {
    return json(
      { error: parsed.error },
      parsed.error === "invalid_body" ? 400 : 401,
    );
  }
  const invocation = parsed.invocation;
  if (invocation.type !== "storage_object_created")
    return json({ outcome: "ignored", why: "not an upload" });
  if (invocation.data.bucketName !== storageBucket())
    return json({ outcome: "ignored", why: "other bucket" });
  const ref = parseDocumentKey(invocation.data.objectKey);
  if (!ref) return json({ outcome: "ignored", why: "not a document key" });
  try {
    return json(await processDocument(ref));
  } catch (error) {
    return transient(error, ref.documentId);
  }
}

function readReprocessBody(body: unknown): DocumentRef | null {
  if (typeof body !== "object" || body === null) return null;
  const { workspaceId, documentId } = body as Record<string, unknown>;
  if (
    typeof workspaceId !== "string" ||
    !workspaceId ||
    workspaceId.includes("/") ||
    !isUuid(documentId)
  )
    return null;
  return { workspaceId, documentId: documentId.toLowerCase() };
}

async function handleReprocess(request: Request): Promise<Response> {
  if (
    !hasBearer(request.headers.get("authorization"), process.env.INGEST_SECRET)
  )
    return json({ error: "unauthorized" }, 401);
  let ref: DocumentRef | null;
  try {
    ref = readReprocessBody(await request.json());
  } catch {
    ref = null;
  }
  if (!ref) return json({ error: "expected { workspaceId, documentId }" }, 400);
  let doc: Awaited<ReturnType<typeof startProcessing>>;
  try {
    doc = await startProcessing(ref);
  } catch (error) {
    return transient(error, ref.documentId);
  }
  if (!doc) return json({ error: "no such document" }, 404);
  const started = ref;
  // The Document is now `processing`; finish after answering so the web
  // app's request doesn't wait on parsing and embedding.
  waitUntil(
    processStartedDocument(started, doc).catch((error: unknown) => {
      console.error(
        JSON.stringify({
          event: "ingest",
          documentId: started.documentId,
          outcome: "transient_error",
          error: errorName(error),
        }),
      );
    }),
  );
  return json({ status: "processing" }, 202);
}

export default {
  async fetch(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (request.method === "POST" && pathname === "/ingest")
      return handleTrigger(request);
    if (request.method === "POST" && pathname === "/reprocess")
      return handleReprocess(request);
    return json({ error: "not found" }, 404);
  },
};
