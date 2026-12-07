import "server-only";
import type { DB } from "@db/types";
import { Pool } from "@neondatabase/serverless";
import {
  Kysely,
  PostgresDialect,
  type PostgresPool,
  sql,
  type Transaction,
} from "kysely";

/** A database handle scoped to one Workspace by RLS. Valid only inside `fn`. */
export type WorkspaceDb = Transaction<DB>;

function databaseUrl() {
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error("DATABASE_URL is not set (see apps/web/.env.local)");
  return url;
}

/**
 * The only way app code reaches the database (TECH-STACK §5, ADR 0002).
 *
 * Opens a transaction as `askdesk_app` (subject to RLS), sets
 * `app.workspace_id` for that transaction only, then runs `fn`. The pool lives
 * for this call alone, so no handle outlives it. Callers must first verify the
 * Teammate belongs to `workspaceId` (see `requireTeammate`).
 */
export async function withWorkspace<T>(
  workspaceId: string,
  fn: (db: WorkspaceDb) => Promise<T>,
): Promise<T> {
  if (!workspaceId) throw new Error("withWorkspace: missing workspaceId");
  const pool = new Pool({ connectionString: databaseUrl() });
  const db = new Kysely<DB>({
    dialect: new PostgresDialect({
      // Neon's Pool is pg-compatible at runtime; its types predate Kysely 0.29's.
      pool: pool as unknown as PostgresPool,
    }),
  });
  try {
    return await db.transaction().execute(async (trx) => {
      await sql`select set_config('app.workspace_id', ${workspaceId}, true)`.execute(
        trx,
      );
      return fn(trx);
    });
  } finally {
    await db.destroy();
  }
}
