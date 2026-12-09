import { z } from "zod";

/** PRD §6 Knowledge limits. */
export const DOCUMENTS_MAX = 50;
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_NAME_MAX = 255;

export const LIMITS_LINE = `PDF, Word, Markdown or text · up to 10 MB · ${DOCUMENTS_MAX} Documents`;

/** Lifecycle written by the dashboard (`uploading`) and the ingest function. */
export const documentStatus = z.enum([
  "uploading",
  "processing",
  "ready",
  "failed",
]);
export type DocumentStatus = z.infer<typeof documentStatus>;

/** Failure line when the browser's upload never reached storage. */
export const UPLOAD_DIDNT_FINISH =
  "The upload didn't finish. Upload the file again.";

type Extension = "pdf" | "docx" | "md" | "txt";

/** The content type stored and signed for each accepted extension. */
export const CONTENT_TYPES: Record<Extension, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  md: "text/markdown",
  txt: "text/plain",
};

/** `accept` attribute for the file picker. */
export const ACCEPT_ATTRIBUTE = Object.keys(CONTENT_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

// Browsers often send nothing (or a generic type) for .md, and OSes disagree
// on Markdown's type, so a blank or generic MIME is fine. A MIME that names a
// different kind of file (an image renamed to .pdf) is not.
const UNKNOWN_MIME = new Set(["", "application/octet-stream"]);
const ALLOWED_MIME: Record<Extension, Set<string>> = {
  pdf: new Set(["application/pdf", "application/x-pdf"]),
  docx: new Set([CONTENT_TYPES.docx, "application/zip"]),
  md: new Set(["text/markdown", "text/x-markdown", "text/plain"]),
  txt: new Set(["text/plain"]),
};

/** Last path segment, trimmed, without control characters. */
export function sanitizeName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() ?? "";
  // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
  return base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function isAccepted(ext: string): ext is Extension {
  return Object.hasOwn(CONTENT_TYPES, ext);
}

/** What the browser tells us about a picked file. */
export const uploadInputSchema = z.object({
  name: z.string().max(4096),
  size: z.number().int().nonnegative(),
  type: z.string().max(255),
});
export type UploadInput = z.infer<typeof uploadInputSchema>;

export type UploadCheck =
  | { ok: true; name: string; size: number; contentType: string }
  | { ok: false; error: string };

/** Shared by the file picker and `createUpload`, so both reject alike. */
export function checkUpload(input: UploadInput): UploadCheck {
  const name = sanitizeName(input.name);
  const label = name || "This file";
  if (!name) return { ok: false, error: "The file needs a name." };
  if (name.length > DOCUMENT_NAME_MAX) {
    return {
      ok: false,
      error: `${label.slice(0, 40)}… has a name longer than ${DOCUMENT_NAME_MAX} characters. Rename it and upload again.`,
    };
  }
  const ext = extensionOf(name);
  const mime = input.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (
    !isAccepted(ext) ||
    !(UNKNOWN_MIME.has(mime) || ALLOWED_MIME[ext].has(mime))
  ) {
    return {
      ok: false,
      error: `${label} isn't supported. Upload a PDF, Word (.docx), Markdown or text file.`,
    };
  }
  if (input.size === 0) return { ok: false, error: `${label} is empty.` };
  if (input.size > DOCUMENT_MAX_BYTES) {
    return { ok: false, error: `${label} is over 10 MB.` };
  }
  return { ok: true, name, size: input.size, contentType: CONTENT_TYPES[ext] };
}

/** Object key agreed with the ingest function. */
export function documentObjectKey(
  workspaceId: string,
  documentId: string,
): string {
  return `workspaces/${workspaceId}/documents/${documentId}`;
}
