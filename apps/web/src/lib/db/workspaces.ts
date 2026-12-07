import { withWorkspace } from "./with-workspace";

/**
 * Creates the Workspace's `workspaces` row if it doesn't exist yet. Called by
 * onboarding right after the Organization is created, and on dashboard load
 * for Organizations created before this table existed.
 */
export async function ensureWorkspaceRow(id: string, name: string) {
  await withWorkspace(id, async (db) => {
    // Read first so the usual page load doesn't write.
    const existing = await db
      .selectFrom("workspaces")
      .select("id")
      .where("id", "=", id)
      .executeTakeFirst();
    if (existing) return;
    await db
      .insertInto("workspaces")
      .values({ id, name })
      .onConflict((oc) => oc.column("id").doNothing())
      .execute();
  });
}
