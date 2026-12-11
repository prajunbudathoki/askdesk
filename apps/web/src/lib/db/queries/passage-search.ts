import { sql } from "kysely";
import type { WorkspaceDb } from "../with-workspace";

// Hybrid Passage search (TECH-STACK §5 Search). Runs inside withWorkspace, so
// RLS scopes it; every query also filters `workspace_id` explicitly (PRD §9).
// Raw `sql` only for the pgvector and full-text parts (AGENTS.md).

export type PassageHit = {
  id: string;
  documentName: string;
  heading: string | null;
  content: string;
};

export type SearchHits = {
  /** Nearest by cosine distance, best first. `similarity` = 1 − distance. */
  vector: (PassageHit & { similarity: number })[];
  /** Full-text matches ranked by ts_rank_cd, best first. */
  text: (PassageHit & { rank: number })[];
};

/** Candidates from Passages of `ready` Documents only. */
function readyPassages(db: WorkspaceDb, workspaceId: string) {
  return db
    .selectFrom("passages")
    .innerJoin("documents", (join) =>
      join
        .onRef("documents.id", "=", "passages.document_id")
        .onRef("documents.workspace_id", "=", "passages.workspace_id"),
    )
    .select([
      "passages.id",
      "documents.name as documentName",
      "passages.heading",
      "passages.content",
    ])
    .where("passages.workspace_id", "=", workspaceId)
    .where("documents.workspace_id", "=", workspaceId)
    .where("documents.status", "=", "ready");
}

export async function searchPassages(
  db: WorkspaceDb,
  workspaceId: string,
  query: {
    /** pgvector literal of the query embedding (`toVectorLiteral`). */
    embedding: string;
    /** The Visitor's text, for websearch_to_tsquery. */
    text: string;
    limit: number;
  },
): Promise<SearchHits> {
  const distance = sql<number>`passages.embedding <=> ${query.embedding}::vector`;
  const tsquery = sql`websearch_to_tsquery('english', ${query.text})`;

  const [vector, text] = await Promise.all([
    readyPassages(db, workspaceId)
      .select(sql<number>`1 - (${distance})`.as("similarity"))
      .orderBy(distance)
      .limit(query.limit)
      .execute(),
    readyPassages(db, workspaceId)
      .select(sql<number>`ts_rank_cd(passages.search, ${tsquery})`.as("rank"))
      .where(sql<boolean>`passages.search @@ ${tsquery}`)
      .orderBy("rank", "desc")
      .orderBy("passages.id")
      .limit(query.limit)
      .execute(),
  ]);
  return {
    vector: vector.map((r) => ({ ...r, similarity: Number(r.similarity) })),
    text: text.map((r) => ({ ...r, rank: Number(r.rank) })),
  };
}

/** Whether the Workspace has any Document the Assistant can answer from. */
export async function hasReadyDocuments(
  db: WorkspaceDb,
  workspaceId: string,
): Promise<boolean> {
  const row = await db
    .selectFrom("documents")
    .select("id")
    .where("workspace_id", "=", workspaceId)
    .where("status", "=", "ready")
    .limit(1)
    .executeTakeFirst();
  return !!row;
}
