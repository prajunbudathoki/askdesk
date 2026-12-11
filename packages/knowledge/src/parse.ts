import mammoth from "mammoth";
import { extractText } from "unpdf";
import { ProcessingFailure } from "./failure";
import { type DocumentKind, decodeText, detectKind } from "./sniff";
import {
  type PassageDraft,
  pdfPagesToPassages,
  sectionsToPassages,
  splitHtml,
  splitMarkdown,
} from "./split";

/**
 * Checks a Document's bytes against its file name, then extracts and splits
 * its text into Passages, locally (no file is sent to a model). Throws a
 * ProcessingFailure for a wrong type, unreadable or empty file.
 */
export async function extractPassages(
  name: string,
  bytes: Uint8Array,
): Promise<{ kind: DocumentKind; passages: PassageDraft[] }> {
  const kind = detectKind(name, bytes);
  return { kind, passages: await toPassages(kind, bytes) };
}

/** Parses a Document's bytes into Passages. Throws a ProcessingFailure for unreadable or empty files. */
export async function toPassages(
  kind: DocumentKind,
  bytes: Uint8Array,
): Promise<PassageDraft[]> {
  const passages = await parse(kind, bytes);
  if (passages.length === 0)
    throw new ProcessingFailure(kind === "pdf" ? "no_text_pdf" : "no_text");
  return passages;
}

async function parse(
  kind: DocumentKind,
  bytes: Uint8Array,
): Promise<PassageDraft[]> {
  switch (kind) {
    case "pdf": {
      const pages = await unreadableOnError(async () => {
        // unpdf may transfer (detach) the buffer it is given, so pass a copy.
        const { text } = await extractText(new Uint8Array(bytes), {
          mergePages: false,
        });
        return text;
      });
      return pdfPagesToPassages(pages);
    }
    case "docx": {
      const html = await unreadableOnError(async () => {
        const result = await mammoth.convertToHtml(
          { buffer: Buffer.from(bytes) },
          // Images carry no text; skip them rather than inlining base64.
          {
            convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
          },
        );
        return result.value;
      });
      return sectionsToPassages(splitHtml(html));
    }
    case "md":
    case "txt": {
      const text = decodeText(bytes);
      if (text === null) throw new ProcessingFailure("wrong_type");
      return kind === "md"
        ? sectionsToPassages(splitMarkdown(text))
        : sectionsToPassages([{ heading: null, text }]);
    }
  }
}

async function unreadableOnError<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw new ProcessingFailure("unreadable", { cause: error });
  }
}
