import type { WorkspaceDb } from "../with-workspace";

export type SetupProgress = {
  /** At least one Document is ready for the Assistant. */
  documentReady: boolean;
  /** At least one Allowed domain besides localhost. */
  domainAdded: boolean;
  /** The widget has loaded on an allowed site. */
  widgetSeen: boolean;
};

export async function getSetupProgress(
  db: WorkspaceDb,
): Promise<SetupProgress> {
  const [doc, domain, workspace] = await Promise.all([
    db
      .selectFrom("documents")
      .select("id")
      .where("status", "=", "ready")
      .limit(1)
      .executeTakeFirst(),
    db.selectFrom("allowed_domains").select("id").limit(1).executeTakeFirst(),
    db
      .selectFrom("workspaces")
      .select("widget_last_seen_at")
      .executeTakeFirst(),
  ]);
  return {
    documentReady: Boolean(doc),
    domainAdded: Boolean(domain),
    widgetSeen: Boolean(workspace?.widget_last_seen_at),
  };
}
