"use client";

import {
  CircleAlertIcon,
  CircleCheckIcon,
  FileIcon,
  FileTextIcon,
  FileTypeIcon,
  LoaderCircleIcon,
  RotateCwIcon,
  Trash2Icon,
} from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  deleteDocumentAction,
  retryDocument,
} from "@/app/dashboard/documents/actions";
import { Button } from "@/components/ui/button";
import { type DisplayStatus, passagesLabel } from "@/lib/documents/display";
import { CONTENT_TYPES } from "@/lib/documents/upload";

export type DocumentListItem = {
  id: string;
  name: string;
  contentType: string;
  display: DisplayStatus;
  replacing: boolean;
  size: string;
  uploadedAgo: string;
  uploadedAt: string;
};

export function DocumentList({ documents }: { documents: DocumentListItem[] }) {
  return (
    <ul className="flex flex-col divide-y rounded-md border">
      {documents.map((doc) => (
        <DocumentRow key={doc.id} doc={doc} />
      ))}
    </ul>
  );
}

function TypeIcon({ contentType }: { contentType: string }) {
  const Icon =
    contentType === CONTENT_TYPES.pdf
      ? FileTypeIcon
      : contentType === CONTENT_TYPES.docx
        ? FileTextIcon
        : FileIcon;
  return <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />;
}

function typeLabel(contentType: string): string {
  if (contentType === CONTENT_TYPES.pdf) return "PDF";
  if (contentType === CONTENT_TYPES.docx) return "Word";
  if (contentType === CONTENT_TYPES.md) return "Markdown";
  return "Text";
}

function StatusLine({ display }: { display: DisplayStatus }) {
  switch (display.kind) {
    case "uploading":
    case "processing":
      return (
        <span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
          <LoaderCircleIcon
            aria-hidden
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          {display.kind === "uploading" ? "Uploading" : "Processing"}
        </span>
      );
    case "ready":
      return (
        <span className="inline-flex items-center gap-1.5 text-xs">
          <CircleCheckIcon aria-hidden className="size-3.5 text-success" />
          <span>Ready</span>
          <span className="text-muted-foreground">
            · {passagesLabel(display.passages)}
          </span>
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex min-w-0 items-start gap-1.5 text-xs">
          <CircleAlertIcon
            aria-hidden
            className="mt-px size-3.5 shrink-0 text-destructive"
          />
          <span>
            <span className="text-destructive">Failed:</span>{" "}
            <span className="text-muted-foreground">{display.reason}</span>
          </span>
        </span>
      );
  }
}

function DocumentRow({ doc }: { doc: DocumentListItem }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // Move focus into the confirm step and back out of it.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
    else if (wasConfirming.current) deleteRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  // Which action is running: the transition also stays pending while the
  // refreshed list streams in, so labels can't rely on `pending` alone.
  const [busy, setBusy] = useState<"retry" | "delete" | null>(null);

  function run(
    kind: "retry" | "delete",
    action: () => Promise<{ ok: boolean; error?: string }>,
  ) {
    setError(null);
    setBusy(kind);
    startTransition(async () => {
      const result = await action().catch(() => ({
        ok: false,
        error: "Something went wrong. Check your connection and try again.",
      }));
      if (!result.ok) {
        setError(result.error ?? "Something went wrong.");
        setConfirming(false);
        setBusy(null);
      } else if (kind === "retry") {
        setBusy(null);
      }
      // A deleted row stays in "Deleting…" until the refreshed list drops it.
    });
  }

  const title = doc.replacing ? `Replacing ${doc.name}` : doc.name;

  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap">
        <TypeIcon contentType={doc.contentType} />
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <span className="truncate text-sm" title={title}>
            {doc.replacing && (
              <span className="text-muted-foreground">Replacing </span>
            )}
            {doc.name}
          </span>
          <StatusLine display={doc.display} />
        </div>
        <span className="text-muted-foreground text-xs tabular-nums">
          <span className="sr-only">{typeLabel(doc.contentType)}, </span>
          {doc.size}
          <span aria-hidden> · </span>
          <time title={doc.uploadedAt} className="ml-0">
            <span className="sr-only">uploaded </span>
            {doc.uploadedAgo === "now" ? "just now" : doc.uploadedAgo}
          </time>
        </span>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {confirming ? (
            <fieldset
              aria-label={`Delete ${doc.name}?`}
              className="flex items-center gap-1"
              onKeyDown={(e) => {
                if (e.key === "Escape") setConfirming(false);
              }}
            >
              <span className="hidden text-muted-foreground text-xs sm:inline">
                Delete?
              </span>
              <Button
                ref={cancelRef}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirming(false)}
                disabled={busy === "delete"}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={pending}
                onClick={() =>
                  run("delete", () => deleteDocumentAction(doc.id))
                }
              >
                {busy === "delete" ? "Deleting…" : "Delete"}
              </Button>
            </fieldset>
          ) : (
            <>
              {doc.display.kind === "failed" && doc.display.canRetry && (
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  disabled={pending}
                  onClick={() => run("retry", () => retryDocument(doc.id))}
                >
                  <RotateCwIcon aria-hidden />
                  {busy === "retry" ? "Retrying…" : "Retry"}
                </Button>
              )}
              <Button
                ref={deleteRef}
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Delete ${doc.name}`}
                disabled={pending}
                onClick={() => setConfirming(true)}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </>
          )}
        </div>
      </div>
      {confirming && (
        <p className="text-muted-foreground text-xs">
          The Assistant stops answering from it. This can't be undone.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </li>
  );
}
