import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type * as React from "react";
import { activeOrganizationId } from "@/lib/auth/organizations";
import { getSession, getWorkspaces } from "@/lib/auth/session";
import { DashboardShell } from "./dashboard-shell";

const SIGN_IN = `/auth/sign-in?redirectTo=${encodeURIComponent("/dashboard")}`;

/**
 * Verifies the session and Workspace, then renders the shell around
 * `children`. Dashboard pages only render through here, so they never show
 * without a signed-in Teammate who belongs to a Workspace.
 * Reads cookies: render inside <Suspense>.
 */
export async function DashboardGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session?.user) redirect(SIGN_IN);
  // Neon enforces verification; this is a second line of defence.
  if ((session.user as { emailVerified?: boolean }).emailVerified === false) {
    redirect(
      `/auth/verify-email?email=${encodeURIComponent(session.user.email)}`,
    );
  }

  const workspaces = await getWorkspaces();
  if (workspaces.length === 0) redirect("/onboarding/workspace");

  const activeId = activeOrganizationId(session.session);
  const workspace = workspaces.find((w) => w.id === activeId) ?? workspaces[0];

  const sidebarState = (await cookies()).get("sidebar_state")?.value;

  return (
    <DashboardShell
      teammate={{
        name: session.user.name ?? "",
        email: session.user.email ?? "",
        image: session.user.image ?? null,
      }}
      workspaceName={workspace?.name ?? "Workspace"}
      defaultOpen={sidebarState !== "false"}
    >
      {children}
    </DashboardShell>
  );
}
