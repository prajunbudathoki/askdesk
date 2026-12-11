import { ProcessingFailure } from "./failure";

export type DocumentKind = "pdf" | "docx" | "md" | "txt";

/** The kind a Document claims to be, from its file name. */
export function kindFromName(name: string): DocumentKind | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  switch (ext) {
    case "pdf":
      return "pdf";
    case "docx":
      return "docx";
    case "md":
    case "markdown":
      return "md";
    case "txt":
      return "txt";
    default:
      return null;
  }
}

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
  return prefix.every((b, i) => bytes[i] === b);
}

/** The real type of the bytes: PDF, ZIP (docx), UTF-8 text, or unknown. */
export function sniff(bytes: Uint8Array): "pdf" | "zip" | "text" | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "pdf"; // %PDF
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "zip"; // PK\x03\x04
  return decodeText(bytes) === null ? null : "text";
}

/** Decodes UTF-8 text (BOM stripped), or null if it isn't valid text without NULs. */
export function decodeText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(
      bytes,
    );
  } catch {
    return null;
  }
}

/** Checks the bytes match the kind the file name claims; throws `wrong_type` otherwise. */
export function detectKind(name: string, bytes: Uint8Array): DocumentKind {
  const claimed = kindFromName(name);
  const actual = sniff(bytes);
  const ok =
    (claimed === "pdf" && actual === "pdf") ||
    (claimed === "docx" && actual === "zip") ||
    ((claimed === "md" || claimed === "txt") && actual === "text");
  if (!claimed || !ok) throw new ProcessingFailure("wrong_type");
  return claimed;
}
