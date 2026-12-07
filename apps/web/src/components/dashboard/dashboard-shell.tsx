import type * as React from "react";
import {
  Sidebar,
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { AppSidebar } from "./app-sidebar";
import { DashboardHeader } from "./dashboard-header";
import { DashboardSidebarProvider } from "./dashboard-sidebar-provider";
import type { DashboardTeammate } from "./types";

const SHELL_STYLE = {
  "--sidebar-width": "calc(var(--spacing) * 72)",
  "--header-height": "calc(var(--spacing) * 12)",
} as React.CSSProperties;

export function DashboardShell({
  teammate,
  workspaceName,
  defaultOpen,
  children,
}: {
  teammate: DashboardTeammate;
  workspaceName: string;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  return (
    <DashboardSidebarProvider defaultOpen={defaultOpen} style={SHELL_STYLE}>
      <AppSidebar
        variant="inset"
        teammate={teammate}
        workspaceName={workspaceName}
      />
      <SidebarInset>
        <DashboardHeader />
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </SidebarInset>
    </DashboardSidebarProvider>
  );
}

/** Static stand-in for the shell while the session and Workspace load. */
export function DashboardShellSkeleton() {
  return (
    <SidebarProvider style={SHELL_STYLE} aria-busy="true">
      <Sidebar collapsible="icon" variant="inset">
        <div className="flex items-center gap-2.5 p-2">
          <Skeleton className="size-8 rounded-lg" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
        </div>
        <div className="flex flex-col gap-2 p-2">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
        <div className="mt-auto flex items-center gap-2 p-2">
          <Skeleton className="size-8 rounded-lg" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-3 w-32" />
          </div>
        </div>
      </Sidebar>
      <SidebarInset>
        <div className="flex h-(--header-height) shrink-0 items-center gap-3 border-b px-4 lg:px-6">
          <Skeleton className="size-7" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="flex flex-1 flex-col" />
      </SidebarInset>
    </SidebarProvider>
  );
}
