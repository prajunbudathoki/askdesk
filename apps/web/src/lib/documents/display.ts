import { type DocumentStatus, UPLOAD_DIDNT_FINISH } from "./upload";

/** An upload that never completed after this long never arrived. */
export const STALE_UPLOAD_MS = 15 * 60 * 1000;

/**
 * Processing with no progress for this long stopped (the server restarted
 * mid-way): it shows as failed, and Retry may claim it again.
 */
export const STALE_PROCESSING_MS = 15 * 60 * 1000;

export const PROCESSING_STOPPED =
  "Processing stopped before it finished. Try again.";

export type DocumentRecord = {
  id: string;
  name: string;
  contentType: string;
  sizeBytes: number;
  status: DocumentStatus;
  error: string | null;
  passageCount: number;
  createdAt: Date;
  /** While processing: last progress. Once ready or failed: when it ended. */
  processedAt: Date | null;
};

export type DisplayStatus =
  | { kind: "uploading" }
  | { kind: "processing" }
  | { kind: "ready"; passages: number }
  | { kind: "failed"; reason: string; canRetry: boolean };

export type DisplayDocument = DocumentRecord & {
  display: DisplayStatus;
  /** A newer upload of a name that already has a Document. */
  replacing: boolean;
};

/** A `processing` Document whose worker made no progress for too long. */
export function isStaleProcessing(
  doc: Pick<DocumentRecord, "status" | "createdAt" | "processedAt">,
  now: Date,
): boolean {
  const since = doc.processedAt ?? doc.createdAt;
  return (
    doc.status === "processing" &&
    now.getTime() - since.getTime() > STALE_PROCESSING_MS
  );
}

export function displayStatus(
  doc: Pick<
    DocumentRecord,
    "status" | "error" | "passageCount" | "createdAt" | "processedAt"
  >,
  now: Date,
): DisplayStatus {
  switch (doc.status) {
    case "uploading":
      return now.getTime() - doc.createdAt.getTime() > STALE_UPLOAD_MS
        ? { kind: "failed", reason: UPLOAD_DIDNT_FINISH, canRetry: false }
        : { kind: "uploading" };
    case "processing":
      return isStaleProcessing(doc, now)
        ? { kind: "failed", reason: PROCESSING_STOPPED, canRetry: true }
        : { kind: "processing" };
    case "ready":
      return { kind: "ready", passages: doc.passageCount };
    case "failed": {
      const reason = doc.error ?? "Processing failed.";
      // Retry reprocesses the stored file; a failed upload stored nothing.
      return {
        kind: "failed",
        reason,
        canRetry: reason !== UPLOAD_DIDNT_FINISH,
      };
    }
  }
}

export function isInProgress(display: DisplayStatus): boolean {
  return display.kind === "uploading" || display.kind === "processing";
}

/**
 * Display state for the list, newest first. An in-progress upload whose name
 * an older Document already has is shown as replacing it: processing
 * removes the older one only once the new one is ready.
 */
export function toDisplayDocuments(
  docs: DocumentRecord[],
  now: Date,
): DisplayDocument[] {
  const sorted = [...docs].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  return sorted.map((doc) => {
    const display = displayStatus(doc, now);
    const replacing =
      isInProgress(display) &&
      sorted.some(
        (other) =>
          other.id !== doc.id &&
          other.name === doc.name &&
          other.createdAt.getTime() < doc.createdAt.getTime(),
      );
    return { ...doc, display, replacing };
  });
}

/** "820 B", "12 KB", "1.4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
}

/** "Ready · 1 Passage" style count. */
export function passagesLabel(count: number): string {
  return `${count} ${count === 1 ? "Passage" : "Passages"}`;
}
