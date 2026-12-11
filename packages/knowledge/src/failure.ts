import { EmbeddingInputTooLongError } from "./embed";

/**
 * Why a Document failed. The message is shown to Teammates verbatim, so it is
 * plain language and one line (PRD §6 Knowledge).
 */
export const FAILURE_REASONS = {
  // Scanned, image-only PDFs need OCR, which v1 doesn't do (PRD §7, §8).
  no_text_pdf: "No text found: is this a scanned PDF?",
  no_text: "No text found in this file.",
  wrong_type: "This file isn't a PDF, Word document, Markdown or text file.",
  too_large: "The file is larger than 10 MB.",
  missing_object: "The upload didn't finish. Upload the file again.",
  unreadable: "Couldn't read this file. Is it damaged or password-protected?",
  too_long: "This file is too long to process.",
  passage_too_long: "Part of this file is too dense to process.",
  unavailable: "Couldn't process right now. Try again later.",
} as const;

export type FailureCode = keyof typeof FAILURE_REASONS;

/** A permanent outcome for this attempt: the Document is marked `failed`. */
export class ProcessingFailure extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode, options?: { cause?: unknown }) {
    super(FAILURE_REASONS[code], options);
    this.name = "ProcessingFailure";
    this.code = code;
  }
}

/** Maps any error from processing to the reason a Teammate sees. */
export function failureFor(error: unknown): ProcessingFailure {
  if (error instanceof ProcessingFailure) return error;
  if (error instanceof EmbeddingInputTooLongError)
    return new ProcessingFailure("passage_too_long", { cause: error });
  // EmbeddingUnavailableError (Ollama down, model missing) and anything
  // unexpected: the file may be fine, so the Teammate can Retry later.
  return new ProcessingFailure("unavailable", { cause: error });
}
