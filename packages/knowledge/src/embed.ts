import { EMBEDDING } from "@askdesk/core";

// Embeddings come from nomic-embed-text on Ollama (ADR 0004). Ollama already
// L2-normalizes `/api/embed` output, so vectors are stored as returned.

const DEFAULT_BASE_URL = "http://localhost:11434";
/** Inputs per `/api/embed` request. */
export const EMBED_BATCH_SIZE = 32;
/** Per request; the first call after a cold start also loads the model. */
export const EMBED_REQUEST_TIMEOUT_MS = 60_000;
/** How long Ollama keeps the model in memory after a request. */
const KEEP_ALIVE = "10m";

/**
 * Embedding isn't possible right now: Ollama is unreachable or timed out, the
 * model isn't pulled, or the response was malformed. Callers treat it as
 * transient (a Document fails with "try again later"; the Assistant hands off).
 */
export class EmbeddingUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "EmbeddingUnavailableError";
  }
}

/**
 * One input exceeds the model's context window. We embed with
 * `truncate: false` so this fails loudly instead of silently embedding only
 * the start of the text. A subclass, so callers catching
 * EmbeddingUnavailableError still catch it.
 */
export class EmbeddingInputTooLongError extends EmbeddingUnavailableError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "EmbeddingInputTooLongError";
  }
}

export interface EmbedOptions {
  signal?: AbortSignal;
}

function baseUrl(): string {
  return (process.env.OLLAMA_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

/** Embeds Passage text (each prefixed `search_document: `), in input order. */
export async function embedDocuments(
  texts: string[],
  opts: EmbedOptions = {},
): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts
      .slice(i, i + EMBED_BATCH_SIZE)
      .map((t) => EMBEDDING.documentPrefix + t);
    out.push(...(await embedBatch(batch, opts)));
  }
  return out;
}

/** Embeds a search query (prefixed `search_query: `). */
export async function embedQuery(
  text: string,
  opts: EmbedOptions = {},
): Promise<number[]> {
  const [vector] = await embedBatch([EMBEDDING.queryPrefix + text], opts);
  if (!vector) throw new EmbeddingUnavailableError("Ollama returned no vector");
  return vector;
}

/**
 * A vector as a pgvector literal, for `sql\`${toVectorLiteral(v)}::vector\``.
 * Throws unless it has exactly EMBEDDING.dimensions finite numbers.
 */
export function toVectorLiteral(v: number[]): string {
  assertVector(v);
  return `[${v.join(",")}]`;
}

function assertVector(v: unknown): asserts v is number[] {
  if (!Array.isArray(v) || v.length !== EMBEDDING.dimensions) {
    throw new EmbeddingUnavailableError(
      `Expected a ${EMBEDDING.dimensions}-dimension vector, got ${
        Array.isArray(v) ? v.length : typeof v
      }`,
    );
  }
  for (const x of v) {
    if (typeof x !== "number" || !Number.isFinite(x)) {
      throw new EmbeddingUnavailableError("Vector has a non-finite value");
    }
  }
}

async function embedBatch(
  input: string[],
  opts: EmbedOptions,
): Promise<number[][]> {
  if (input.length === 0) return [];
  const url = `${baseUrl()}/api/embed`;
  const timeout = AbortSignal.timeout(EMBED_REQUEST_TIMEOUT_MS);
  const signal = opts.signal
    ? AbortSignal.any([opts.signal, timeout])
    : timeout;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: EMBEDDING.model,
        input,
        truncate: false,
        keep_alive: KEEP_ALIVE,
      }),
      signal,
    });
  } catch (error) {
    // The caller cancelled: propagate their reason, not "unavailable".
    if (opts.signal?.aborted) throw opts.signal.reason ?? error;
    const why = timeout.aborted
      ? `timed out after ${EMBED_REQUEST_TIMEOUT_MS / 1000}s`
      : "is unreachable";
    throw new EmbeddingUnavailableError(
      `Ollama at ${baseUrl()} ${why}. Is it running (\`ollama serve\`)?`,
      { cause: error },
    );
  }

  if (!res.ok) {
    const detail = await errorDetail(res);
    if (res.status === 404 || /not found/i.test(detail)) {
      throw new EmbeddingUnavailableError(
        `Ollama doesn't have the ${EMBEDDING.model} model. Run \`ollama pull ${EMBEDDING.model}\`. (${detail})`,
      );
    }
    if (/context length|too long|exceeds/i.test(detail)) {
      throw new EmbeddingInputTooLongError(
        `An input is longer than ${EMBEDDING.model}'s context window. (${detail})`,
      );
    }
    throw new EmbeddingUnavailableError(
      `Ollama embed failed with HTTP ${res.status}. (${detail})`,
    );
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch (error) {
    if (opts.signal?.aborted) throw opts.signal.reason ?? error;
    throw new EmbeddingUnavailableError("Ollama sent invalid JSON", {
      cause: error,
    });
  }
  const embeddings = (body as { embeddings?: unknown } | null)?.embeddings;
  if (!Array.isArray(embeddings) || embeddings.length !== input.length) {
    throw new EmbeddingUnavailableError(
      `Ollama returned ${
        Array.isArray(embeddings) ? embeddings.length : "no"
      } embeddings for ${input.length} inputs`,
    );
  }
  for (const v of embeddings) assertVector(v);
  return embeddings as number[][];
}

async function errorDetail(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  try {
    const parsed = JSON.parse(text) as { error?: unknown };
    if (typeof parsed.error === "string") return parsed.error.slice(0, 300);
  } catch {
    // Not JSON: use the raw text.
  }
  return text.slice(0, 300) || res.statusText;
}
