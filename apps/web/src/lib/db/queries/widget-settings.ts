import type { WidgetSettings } from "@/lib/widget/settings";
import type { WorkspaceDb } from "../with-workspace";

/** The Workspace's widget settings (RLS limits this to the current Workspace). */
export async function getWidgetSettings(
  db: WorkspaceDb,
): Promise<WidgetSettings | null> {
  const row = await db
    .selectFrom("workspaces")
    .select(["assistant_name", "accent_color", "greeting"])
    .executeTakeFirst();
  return row
    ? {
        assistantName: row.assistant_name,
        accentColor: row.accent_color,
        greeting: row.greeting,
      }
    : null;
}

export async function updateWidgetSettings(
  db: WorkspaceDb,
  workspaceId: string,
  settings: WidgetSettings,
): Promise<boolean> {
  const result = await db
    .updateTable("workspaces")
    .set({
      assistant_name: settings.assistantName,
      accent_color: settings.accentColor,
      greeting: settings.greeting,
    })
    .where("id", "=", workspaceId)
    .executeTakeFirst();
  return Number(result.numUpdatedRows) === 1;
}
