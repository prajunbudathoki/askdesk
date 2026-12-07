import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type * as React from "react";
import { getSession } from "@/lib/auth/session";
import { getTeammate } from "@/lib/auth/teammate";
import { ensureWorkspaceRow } from "@/lib/db/workspaces";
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

  const teammate = await getTeammate();
  if (!teammate) redirect("/onboarding/workspace");
  // Organizations created before the workspaces table get their row here.
  await ensureWorkspaceRow(teammate.workspaceId, teammate.workspaceName);

  const sidebarState = (await cookies()).get("sidebar_state")?.value;

  return (
    <DashboardShell
      teammate={{
        name: session.user.name ?? "",
        email: session.user.email ?? "",
        image: session.user.image ?? null,
      }}
      workspaceName={teammate.workspaceName}
      defaultOpen={sidebarState !== "false"}
    >
      {children}
    </DashboardShell>
  );
}
