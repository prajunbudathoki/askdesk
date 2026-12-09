import { type TeammateRole, teammateRole } from "@askdesk/core";
import { cache } from "react";
import { activeOrganizationId, organizations } from "./organizations";
import { getSession, getWorkspaces } from "./session";

/** The signed-in Teammate and the Workspace they act in. */
export type Teammate = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  emailVerified: boolean;
  workspaceId: string;
  workspaceName: string;
};

/**
 * The signed-in Teammate and their Workspace, or null when signed out or not
 * in a Workspace. Membership comes from Neon Auth's organization list (never
 * from a client-supplied id), so a Workspace id returned here is safe to pass
 * to `withWorkspace`. Throws if the membership lookup fails.
 */
export const getTeammate = cache(async (): Promise<Teammate | null> => {
  const session = await getSession();
  if (!session?.user) return null;
  const workspaces = await getWorkspaces();
  const activeId = activeOrganizationId(session.session);
  const workspace = workspaces.find((w) => w.id === activeId) ?? workspaces[0];
  if (!workspace) return null;
  const user = session.user as typeof session.user & {
    emailVerified?: boolean;
  };
  return {
    id: user.id,
    name: user.name || user.email || "Teammate",
    email: user.email ?? "",
    image: user.image ?? null,
    emailVerified: user.emailVerified !== false,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
  };
});

/**
 * The Teammate's role in `workspaceId` (`owner` or `member`). Fails closed:
 * any doubt returns null, so callers treat it as "not the Owner". A separate
 * upstream call, so only pages and actions that need the role pay for it.
 */
export const getTeammateRole = cache(async function getTeammateRole(
  workspaceId: string,
): Promise<TeammateRole | null> {
  try {
    const { data, error } = await organizations.getActiveMemberRole({
      query: { organizationId: workspaceId },
    });
    if (error || !data) return null;
    const parsed = teammateRole.safeParse(data.role);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
});
