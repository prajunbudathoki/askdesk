import { embedQuery, toVectorLiteral } from "@askdesk/knowledge";
import {
  type PassageHit,
  searchPassages,
} from "@/lib/db/queries/passage-search";
import { withWorkspace } from "@/lib/db/with-workspace";

/** Retrieval tuning, in one place. Revisit with `pnpm eval`. */
export const RETRIEVAL = {
  /** Candidates from each of vector and full-text search. */
  candidates: 20,
  /** Passages given to the answer prompt. */
  keep: 6,
  /** Reciprocal Rank Fusion constant. */
  rrfK: 60,
  /** Vector-only hits below this cosine similarity are dropped. */
  minSimilarity: 0.45,
} as const;

export type RetrievedPassage = PassageHit & { score: number };

/**
 * Merges vector and full-text hits with Reciprocal Rank Fusion. A vector hit
 * below `minSimilarity` counts only if full-text search also found it.
 */
export function fusePassages(
  hits: {
    vector: readonly (PassageHit & { similarity: number })[];
    text: readonly (PassageHit & { rank: number })[];
  },
  options: { rrfK: number; keep: number; minSimilarity: number } = RETRIEVAL,
): RetrievedPassage[] {
  const textIds = new Set(hits.text.map((h) => h.id));
  const fused = new Map<string, RetrievedPassage>();
  const add = (hit: PassageHit, rank: number) => {
    const score = 1 / (options.rrfK + rank);
    const existing = fused.get(hit.id);
    if (existing) existing.score += score;
    else
      fused.set(hit.id, {
        id: hit.id,
        documentName: hit.documentName,
        heading: hit.heading,
        content: hit.content,
        score,
      });
  };
  hits.vector.forEach((hit, i) => {
    if (hit.similarity >= options.minSimilarity || textIds.has(hit.id))
      add(hit, i + 1);
  });
  hits.text.forEach((hit, i) => {
    add(hit, i + 1);
  });
  return [...fused.values()]
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, options.keep);
}

export type Retrieve = (
  workspaceId: string,
  question: string,
  signal?: AbortSignal,
) => Promise<RetrievedPassage[]>;

/** Embeds the question (Ollama) and runs hybrid search in this Workspace. */
export const retrievePassages: Retrieve = async (
  workspaceId,
  question,
  signal,
) => {
  const embedding = toVectorLiteral(await embedQuery(question, { signal }));
  const hits = await withWorkspace(workspaceId, (db) =>
    searchPassages(db, workspaceId, {
      embedding,
      text: question,
      limit: RETRIEVAL.candidates,
    }),
  );
  return fusePassages(hits);
};
