import { neon } from "@neon/ai-sdk-provider";
import { embedMany } from "ai";
import { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } from "./config";
import { IngestFailure } from "./failure";

/**
 * Embeds Passage text through the Neon AI Gateway. Documents are embedded
 * unprefixed; only search queries carry the Qwen3 instruction. Any Gateway
 * failure (403 `paid_plan_required`, 5xx after the SDK's retries) becomes the
 * `unavailable` reason so the Document ends `failed`, never stuck.
 */
export async function embedPassages(texts: string[]): Promise<number[][]> {
  let embeddings: number[][];
  try {
    ({ embeddings } = await embedMany({
      model: neon.embeddingModel(EMBEDDING_MODEL),
      values: texts,
      providerOptions: { neon: { dimensions: EMBEDDING_DIMENSIONS } },
      maxParallelCalls: 2,
      maxRetries: 2,
    }));
  } catch (error) {
    throw new IngestFailure("unavailable", { cause: error });
  }
  if (
    embeddings.length !== texts.length ||
    embeddings.some((e) => e.length !== EMBEDDING_DIMENSIONS)
  ) {
    throw new IngestFailure("unavailable", {
      cause: new Error("embedding count or dimension mismatch"),
    });
  }
  return embeddings;
}
