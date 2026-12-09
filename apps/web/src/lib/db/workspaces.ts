import type { WorkspaceDb } from "./with-workspace";

/**
 * Creates the Workspace's `workspaces` row if it doesn't exist yet, inside the
 * caller's `withWorkspace` transaction. Onboarding calls it right after the
 * Organization is created; the Overview calls it for Organizations created
 * before this table existed.
 */
export async function ensureWorkspaceRow(
  db: WorkspaceDb,
  id: string,
  name: string,
) {
  await db
    .insertInto("workspaces")
    .values({ id, name })
    .onConflict((oc) => oc.column("id").doNothing())
    .execute();
}
