/**
 * Why a Document failed. The message is shown to Teammates verbatim, so it is
 * plain language and one line (PRD §6 Knowledge).
 */
export const FAILURE_REASONS = {
  no_text_pdf: "No text found: is this a scanned PDF?",
  no_text: "No text found in this file.",
  wrong_type: "This file isn't a PDF, Word document, Markdown or text file.",
  too_large: "The file is larger than 10 MB.",
  missing_object: "The upload didn't finish. Upload the file again.",
  unreadable: "Couldn't read this file. Is it damaged or password-protected?",
  too_long: "This file is too long to process.",
  unavailable: "Couldn't process right now. Try again later.",
} as const;

export type FailureCode = keyof typeof FAILURE_REASONS;

/** A permanent outcome for this attempt: the Document is marked `failed`. */
export class IngestFailure extends Error {
  readonly code: FailureCode;
  constructor(code: FailureCode, options?: { cause?: unknown }) {
    super(FAILURE_REASONS[code], options);
    this.name = "IngestFailure";
    this.code = code;
  }
}

/** Maps any error from the pipeline to the reason a Teammate sees. */
export function failureFor(error: unknown): IngestFailure {
  if (error instanceof IngestFailure) return error;
  return new IngestFailure("unavailable", { cause: error });
}
