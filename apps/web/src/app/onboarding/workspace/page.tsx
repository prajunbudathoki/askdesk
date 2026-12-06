import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthFrame } from "@/components/auth/auth-frame";
import { SwitchAccount } from "@/components/onboarding/switch-account";
import { WorkspaceForm } from "@/components/onboarding/workspace-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession, getWorkspaces } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Name your Workspace · Ask Desk",
};

const SIGN_IN = `/auth/sign-in?redirectTo=${encodeURIComponent("/onboarding/workspace")}`;

/** Shows the form only to a signed-in Teammate with no Workspace yet. */
async function WorkspaceStep() {
  const session = await getSession();
  if (!session?.user) redirect(SIGN_IN);
  const workspaces = await getWorkspaces();
  if (workspaces.length > 0) redirect("/dashboard");
  return (
    <div className="flex flex-col gap-6">
      <WorkspaceForm />
      <SwitchAccount email={session.user.email} />
    </div>
  );
}

function WorkspaceStepSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-full" />
      </div>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}

export default function WorkspaceOnboardingPage() {
  return (
    <AuthFrame>
      <Suspense fallback={<WorkspaceStepSkeleton />}>
        <WorkspaceStep />
      </Suspense>
    </AuthFrame>
  );
}
