/**
 * Why an Assistant turn failed. Every failure hands off (PRD §5); the code's
 * message goes to `assistant_turns.error`, so it never carries secrets or
 * Visitor text.
 */
export type AssistantErrorCode =
  | "not_configured"
  | "rate_limited"
  | "timeout"
  | "model_error"
  | "bad_output"
  | "embedding_unavailable"
  | "unexpected";

export class AssistantError extends Error {
  readonly code: AssistantErrorCode;
  constructor(code: AssistantErrorCode, message: string) {
    super(message);
    this.name = "AssistantError";
    this.code = code;
  }
}

const MAX_ERROR_LENGTH = 200;

/** The short line stored in `assistant_turns.error` for any thrown value. */
export function describeTurnError(error: unknown): string {
  const message =
    error instanceof AssistantError
      ? error.message
      : error instanceof Error && error.name === "EmbeddingUnavailableError"
        ? "Embeddings unavailable"
        : error instanceof Error &&
            (error.name === "TimeoutError" || error.name === "AbortError")
          ? "Timed out"
          : "Unexpected error";
  return message.slice(0, MAX_ERROR_LENGTH);
}
