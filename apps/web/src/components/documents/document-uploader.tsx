"use client";

import { CircleAlertIcon, UploadIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import {
  completeUpload,
  createUpload,
  markUploadFailed,
} from "@/app/dashboard/documents/actions";
import { Button } from "@/components/ui/button";
import {
  ACCEPT_ATTRIBUTE,
  checkUpload,
  DOCUMENTS_MAX,
  LIMITS_LINE,
} from "@/lib/documents/upload";

type Item = {
  key: string;
  name: string;
  /** 0–1 while uploading; null once it failed. */
  progress: number | null;
  error: string | null;
};

const CONCURRENCY = 3;

/** PUTs the file to the presigned URL, reporting progress. */
function putFile(
  url: string,
  file: File,
  contentType: string,
  onProgress: (fraction: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
    xhr.onerror = () => resolve(false);
    xhr.onabort = () => resolve(false);
    xhr.send(file);
  });
}

/** Drop zone and picker. Each file: createUpload → PUT → completeUpload (or, on failure, mark it). */
export function DocumentUploader({
  existingNames,
}: {
  existingNames: string[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);

  function update(key: string, patch: Partial<Item>) {
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  async function uploadOne(key: string, file: File) {
    const created = await createUpload({
      name: file.name,
      size: file.size,
      type: file.type,
    }).catch(() => ({
      ok: false as const,
      error: "Couldn't start the upload. Check your connection and try again.",
    }));
    if (!created.ok) {
      update(key, { progress: null, error: created.error });
      return;
    }
    const sent = await putFile(
      created.uploadUrl,
      file,
      created.contentType,
      (fraction) => update(key, { progress: fraction }),
    );
    if (sent) {
      // Starts processing on the server. If this call is lost, the row stays
      // `uploading` and later shows as an upload that didn't finish.
      const done = await completeUpload(created.documentId).catch(() => ({
        ok: false as const,
        error: "Couldn't start processing. Check your connection.",
      }));
      if (done.ok) setItems((all) => all.filter((i) => i.key !== key));
      else update(key, { progress: null, error: done.error });
    } else {
      await markUploadFailed(created.documentId).catch(() => {});
      update(key, {
        progress: null,
        error: "The upload didn't finish. Upload the file again.",
      });
    }
    router.refresh();
  }

  async function start(files: File[]) {
    if (files.length === 0) return;
    const known = new Set(existingNames);
    let slots = DOCUMENTS_MAX - known.size;
    const queue: { key: string; file: File }[] = [];
    const added: Item[] = [];

    for (const file of files) {
      const key = crypto.randomUUID();
      const check = checkUpload({
        name: file.name,
        size: file.size,
        type: file.type,
      });
      let error = check.ok ? null : check.error;
      if (check.ok && !known.has(check.name)) {
        if (slots <= 0) {
          error = `${check.name}: you've reached ${DOCUMENTS_MAX} Documents. Delete one to upload another.`;
        } else {
          slots -= 1;
          known.add(check.name);
        }
      }
      added.push({
        key,
        name: check.ok ? check.name : file.name,
        progress: error ? null : 0,
        error,
      });
      if (!error) queue.push({ key, file });
    }

    setItems((all) => [...all.filter((i) => i.progress !== null), ...added]);
    const workers = Array.from(
      { length: Math.min(CONCURRENCY, queue.length) },
      async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          await uploadOne(next.key, next.file);
        }
      },
    );
    await Promise.all(workers);
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    void start([...e.dataTransfer.files]);
  }

  return (
    <section
      aria-label="Upload Documents"
      className="flex flex-col gap-4 rounded-[10px] border bg-card p-5"
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the drop target is a mouse shortcut; the button below is the keyboard path */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setDragging(false);
          }
        }}
        onDrop={onDrop}
        data-dragging={dragging || undefined}
        className="flex flex-col items-center gap-3 rounded-md border border-dashed px-4 py-8 text-center transition-colors data-dragging:border-ring data-dragging:bg-muted"
      >
        <UploadIcon aria-hidden className="size-5 text-muted-foreground" />
        <p className="text-sm">Drop files here, or choose them.</p>
        <Button
          type="button"
          variant="liquid"
          size="lg"
          onClick={() => inputRef.current?.click()}
          aria-describedby={hintId}
        >
          Upload Documents
        </Button>
        <p id={hintId} className="text-muted-foreground text-xs">
          {LIMITS_LINE}
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTRIBUTE}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            void start(files);
          }}
        />
      </div>

      {items.length > 0 && (
        <ul aria-live="polite" className="flex flex-col gap-2">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex min-w-0 flex-col gap-1.5 rounded-md border px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                {item.error && (
                  <CircleAlertIcon
                    aria-hidden
                    className="size-4 shrink-0 text-destructive"
                  />
                )}
                <span
                  className="min-w-0 flex-1 truncate text-sm"
                  title={item.name}
                >
                  {item.name}
                </span>
                {item.progress !== null ? (
                  <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                    {Math.round(item.progress * 100)}%
                  </span>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Dismiss ${item.name}`}
                    onClick={() =>
                      setItems((all) => all.filter((i) => i.key !== item.key))
                    }
                  >
                    <XIcon aria-hidden />
                  </Button>
                )}
              </div>
              {item.progress !== null ? (
                <div
                  role="progressbar"
                  aria-label={`Uploading ${item.name}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(item.progress * 100)}
                  className="h-1 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className="h-full bg-foreground transition-[width] duration-200"
                    style={{ width: `${Math.max(2, item.progress * 100)}%` }}
                  />
                </div>
              ) : (
                <p role="alert" className="text-destructive text-xs">
                  {item.error}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
