import { z } from "zod";

export const WORKSPACE_NAME_MAX = 60;

export const workspaceNameSchema = z
  .string({ error: "Enter a Workspace name." })
  .trim()
  .min(1, { error: "Enter a Workspace name." })
  .max(WORKSPACE_NAME_MAX, {
    error: `Use ${WORKSPACE_NAME_MAX} characters or fewer.`,
  });

/**
 * URL-safe, unique-ish slug for a new Workspace: the slugified name (at most
 * 40 chars, "workspace" when nothing is left) plus `-<suffix>`.
 */
export function workspaceSlug(name: string, suffix: string): string {
  const base =
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40)
      .replace(/-+$/g, "") || "workspace";
  const tail = suffix.toLowerCase().replace(/[^a-z0-9]/g, "");
  return tail ? `${base}-${tail}` : base;
}

export type CreateWorkspaceFailure =
  | "slug-taken"
  | "already-has-workspace"
  | "rate-limited"
  | "unknown";

/**
 * Classifies an `auth.organization.create` error. Neon normalizes `code` to a
 * generic value for organization errors, so this reads `status` and `message`.
 */
export function classifyCreateWorkspaceError(error: {
  status?: number | null;
  message?: string | null;
}): CreateWorkspaceFailure {
  const message = (error.message ?? "").toUpperCase().replace(/[\s-]+/g, "_");
  if (error.status === 429) return "rate-limited";
  if (message.includes("MAXIMUM_NUMBER_OF_ORGANIZATIONS"))
    return "already-has-workspace";
  if (
    message.includes("SLUG") ||
    message.includes("ORGANIZATION_ALREADY_EXISTS")
  )
    return "slug-taken";
  return "unknown";
}
