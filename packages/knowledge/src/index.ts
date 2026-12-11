// Document processing (PRD §6 Knowledge, ADR 0004): local text extraction,
// splitting into Passages, and embeddings from nomic-embed-text on Ollama.
export {
  HEADING_MAX_CHARS,
  MAX_FILE_BYTES,
  MAX_PASSAGES,
  PASSAGE_MAX_CHARS,
} from "./config";
export {
  EMBED_BATCH_SIZE,
  EmbeddingInputTooLongError,
  EmbeddingUnavailableError,
  type EmbedOptions,
  embedDocuments,
  embedQuery,
  toVectorLiteral,
} from "./embed";
export {
  FAILURE_REASONS,
  type FailureCode,
  failureFor,
  ProcessingFailure,
} from "./failure";
export { extractPassages, toPassages } from "./parse";
export { type DocumentKind, detectKind, kindFromName } from "./sniff";
export type { PassageDraft } from "./split";

/** The text embedded for a Passage: its heading (when any), then its content. */
export function passageEmbeddingText(p: {
  heading: string | null;
  content: string;
}): string {
  return p.heading ? `${p.heading}\n\n${p.content}` : p.content;
}
