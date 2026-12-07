"use client";

import Link from "next/link";
import type * as React from "react";
import { LogoMark } from "@/components/landing/icons";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";
import type { DashboardTeammate } from "./types";

/** Brand + Workspace name. Display only: one Workspace per Teammate. */
export function SidebarBrand({ workspaceName }: { workspaceName: string }) {
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size="lg"
          tooltip={workspaceName}
          render={<Link href="/dashboard" />}
          className="gap-2.5"
        >
          <span className="flex size-8 shrink-0 items-center justify-center">
            <LogoMark className="size-5" />
          </span>
          <span className="grid min-w-0 flex-1 text-left leading-tight">
            <span className="truncate text-[15px] tracking-[-0.03em]">
              <span className="font-semibold">Ask</span> Desk
            </span>
            <span
              className="truncate text-xs text-muted-foreground"
              title={workspaceName}
            >
              {workspaceName}
            </span>
          </span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

export function AppSidebar({
  teammate,
  workspaceName,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  teammate: DashboardTeammate;
  workspaceName: string;
}) {
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarBrand workspaceName={workspaceName} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain />
      </SidebarContent>
      <SidebarFooter>
        <NavUser teammate={teammate} />
      </SidebarFooter>
    </Sidebar>
  );
}
