"use server";

import { firstFieldErrors } from "@/lib/auth/schemas";
import { getTeammate, getTeammateRole } from "@/lib/auth/teammate";
import { updateWidgetSettings } from "@/lib/db/queries/widget-settings";
import { withWorkspace } from "@/lib/db/with-workspace";
import {
  type WidgetSettings,
  widgetSettingsSchema,
} from "@/lib/widget/settings";

export type SaveWidgetSettingsResult =
  | { ok: true; settings: WidgetSettings }
  | {
      ok: false;
      error: string;
      fieldErrors?: Partial<Record<keyof WidgetSettings, string>>;
    };

/** Saves the widget settings. Owner only (PRD §6). */
export async function saveWidgetSettings(
  input: WidgetSettings,
): Promise<SaveWidgetSettingsResult> {
  const parsed = widgetSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: firstFieldErrors<keyof WidgetSettings>(parsed.error),
    };
  }

  const teammate = await getTeammate();
  if (!teammate)
    return { ok: false, error: "Your session ended. Sign in again." };
  if ((await getTeammateRole(teammate.workspaceId)) !== "owner") {
    return { ok: false, error: "Only the Owner can change widget settings." };
  }

  try {
    const saved = await withWorkspace(teammate.workspaceId, (db) =>
      updateWidgetSettings(db, teammate.workspaceId, parsed.data),
    );
    if (!saved) return { ok: false, error: "Couldn't save. Try again." };
  } catch (err) {
    console.error("[overview] saveWidgetSettings failed", err);
    return { ok: false, error: "Couldn't save. Try again." };
  }
  // No revalidation: the form already holds the saved values, and the page
  // reads fresh settings on every load.
  return { ok: true, settings: parsed.data };
}
