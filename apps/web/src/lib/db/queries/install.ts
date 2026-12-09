import type { WorkspaceDb } from "../with-workspace";

export type InstallStatus = {
  lastSeenAt: Date | null;
  lastSeenOrigin: string | null;
};

export async function getInstallStatus(
  db: WorkspaceDb,
): Promise<InstallStatus> {
  const row = await db
    .selectFrom("workspaces")
    .select(["widget_last_seen_at", "widget_last_seen_origin"])
    .executeTakeFirst();
  return {
    lastSeenAt: row?.widget_last_seen_at ?? null,
    lastSeenOrigin: row?.widget_last_seen_origin ?? null,
  };
}
