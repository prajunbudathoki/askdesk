// Settings for Document processing (TECH-STACK §9). The embedding model and
// dimension are pinned in `@askdesk/core` (EMBEDDING, ADR 0004).

/** Same limit as the upload Server Action and `documents.size_bytes` (PRD §6). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/**
 * Passage sizing, in characters. nomic-embed-text on Ollama may serve only
 * 2,048 tokens of context and we embed with `truncate: false`, so a Passage
 * (plus its heading and task prefix) must stay far below that: 1,500
 * characters is at most ~1,500 tokens even for dense scripts.
 */
export const PASSAGE_TARGET_CHARS = 1100;
export const PASSAGE_MAX_CHARS = 1500;
export const PASSAGE_OVERLAP_CHARS = 200;
/** A heading longer than this is cut before it is stored and embedded. */
export const HEADING_MAX_CHARS = 200;
export const MAX_PASSAGES = 2000;
