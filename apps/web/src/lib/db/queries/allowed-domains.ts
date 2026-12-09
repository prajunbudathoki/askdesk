import type { WorkspaceDb } from "../with-workspace";

export type AllowedDomain = { id: string; domain: string; createdAt: Date };

export async function listAllowedDomains(
  db: WorkspaceDb,
): Promise<AllowedDomain[]> {
  const rows = await db
    .selectFrom("allowed_domains")
    .select(["id", "domain", "created_at"])
    .orderBy("created_at")
    .execute();
  return rows.map((r) => ({
    id: r.id,
    domain: r.domain,
    createdAt: r.created_at,
  }));
}

export type AddDomainOutcome = "added" | "duplicate" | "limit";

/** Adds a normalized domain. `limit` is checked in the same transaction. */
export async function addAllowedDomain(
  db: WorkspaceDb,
  workspaceId: string,
  domain: string,
  max: number,
): Promise<AddDomainOutcome> {
  const { count } = await db
    .selectFrom("allowed_domains")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .executeTakeFirstOrThrow();
  if (Number(count) >= max) return "limit";
  const inserted = await db
    .insertInto("allowed_domains")
    .values({ workspace_id: workspaceId, domain })
    .onConflict((oc) => oc.columns(["workspace_id", "domain"]).doNothing())
    .returning("id")
    .executeTakeFirst();
  return inserted ? "added" : "duplicate";
}

export async function removeAllowedDomain(
  db: WorkspaceDb,
  id: string,
): Promise<void> {
  await db.deleteFrom("allowed_domains").where("id", "=", id).execute();
}
