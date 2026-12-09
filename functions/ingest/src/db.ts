import { attachDatabasePool } from "@neon/functions";
import { Kysely, PostgresDialect, sql, type Transaction } from "kysely";
import pg from "pg";
import type { DB } from "../../../db/types";

/** A database handle scoped to one Workspace by RLS. Valid only inside `fn`. */
export type WorkspaceDb = Transaction<DB>;

let db: Kysely<DB> | undefined;

function database(): Kysely<DB> {
  if (db) return db;
  // Must be the `askdesk_app` pooled URL (set at deploy), not the injected
  // `neondb_owner` one, so RLS applies (TECH-STACK §5).
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString, max: 5 });
  attachDatabasePool(pool);
  db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  return db;
}

/**
 * Mirrors the web app's `withWorkspace`: one transaction as `askdesk_app`,
 * with `app.workspace_id` set for that transaction only. The pool lives at
 * module scope because a Function isolate serves many requests.
 */
export async function withWorkspace<T>(
  workspaceId: string,
  fn: (db: WorkspaceDb) => Promise<T>,
): Promise<T> {
  if (!workspaceId) throw new Error("withWorkspace: missing workspaceId");
  return database()
    .transaction()
    .execute(async (trx) => {
      await sql`select set_config('app.workspace_id', ${workspaceId}, true)`.execute(
        trx,
      );
      return fn(trx);
    });
}
