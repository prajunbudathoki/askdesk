// Pinned settings for Document processing. Changing the embedding model or
// dimension means re-embedding every Document (ADR 0001); the dimension must
// match `passages.embedding vector(1024)` in db/migrations.

export const EMBEDDING_MODEL = "qwen3-embedding-0-6b";
export const EMBEDDING_DIMENSIONS = 1024;

/** Same limit as the upload Server Action and `documents.size_bytes` (PRD §6). */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Passage sizing, in characters (TECH-STACK §9; tuned against the test set). */
export const PASSAGE_TARGET_CHARS = 1200;
export const PASSAGE_MAX_CHARS = 1500;
export const PASSAGE_OVERLAP_CHARS = 200;
export const MAX_PASSAGES = 2000;

export function storageBucket(): string {
  return process.env.STORAGE_BUCKET || "uploads";
}
