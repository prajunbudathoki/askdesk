import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { GetLiveSteps } from "@/components/overview/get-live-steps";
import { WidgetSettingsForm } from "@/components/overview/widget-settings-form";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getTeammate, getTeammateRole } from "@/lib/auth/teammate";
import { getInboxCounts } from "@/lib/db/queries/inbox";
import { getSetupProgress } from "@/lib/db/queries/setup-progress";
import { getWidgetSettings } from "@/lib/db/queries/widget-settings";
import { withWorkspace } from "@/lib/db/with-workspace";
import { ensureWorkspaceRow } from "@/lib/db/workspaces";
import { setupSteps } from "@/lib/overview/setup-steps";
import { DEFAULT_WIDGET_SETTINGS } from "@/lib/widget/settings";

export async function OverviewContent() {
  const teammate = await getTeammate();
  if (!teammate) redirect("/auth/sign-in?redirectTo=%2Fdashboard");

  // Role (Neon Auth) and data (Postgres) are independent: fetch in parallel.
  const [role, { settings, counts, progress }] = await Promise.all([
    getTeammateRole(teammate.workspaceId),
    withWorkspace(teammate.workspaceId, async (db) => {
      // Organizations created before the workspaces table get their row here.
      await ensureWorkspaceRow(
        db,
        teammate.workspaceId,
        teammate.workspaceName,
      );
      return {
        settings: await getWidgetSettings(db),
        counts: await getInboxCounts(db, teammate.id),
        progress: await getSetupProgress(db),
      };
    }),
  ]);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-[560px] flex-col gap-1.5">
          <h1 className="font-medium text-2xl leading-tight tracking-tight">
            Widget
          </h1>
          <p className="text-muted-foreground text-sm">
            Choose how the widget looks on your website. The preview updates as
            you go.
          </p>
        </div>
        <Button
          variant="glass"
          render={<Link href="/dashboard/inbox?tab=waiting" />}
          nativeButton={false}
        >
          {counts.waiting > 0 ? (
            <>
              <span
                aria-hidden
                className="size-2 rounded-full bg-state-waiting"
              />
              {counts.waiting} Waiting
            </>
          ) : (
            "Open Inbox"
          )}
          <ArrowRightIcon aria-hidden />
        </Button>
      </header>

      <GetLiveSteps steps={setupSteps(progress)} />

      <WidgetSettingsForm
        initial={settings ?? DEFAULT_WIDGET_SETTINGS}
        canEdit={role === "owner"}
      />
    </>
  );
}

export function OverviewSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-80" />
      </div>
      <Skeleton className="h-36 rounded-[10px]" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="h-96 rounded-[10px]" />
        <Skeleton className="h-96 rounded-[10px]" />
      </div>
    </div>
  );
}
